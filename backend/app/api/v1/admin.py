from datetime import date, datetime, time, timedelta
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse, Response

from app.api.deps import require_admin, require_super_admin
from app.core.config import settings
from app.core.database import get_db
from app.core.schema_ensure import ensure_admin_api_schema
from app.core.security import get_password_hash
from app.models.models import (
    AdminActivityLog,
    BatchEnrollment,
    BatchMode,
    ClassSession,
    ClassSessionStatus,
    EnrollmentRole,
    JobApplication,
    JobApplicationStatus,
    JobPost,
    JobPostStatus,
    LearningBatch,
    ProjectCatalog,
    ProjectWorkStatus,
    QuizCatalog,
    RegistrationWaitlist,
    User,
    UserActivityLog,
    UserRole,
)
from app.schemas.quiz import QuizBankImportResult, QuizBankRowError
from app.services.quiz_bank_import import import_quiz_bank_rows, parse_quiz_bank_file
from app.schemas.schedule import ClassSessionCreate, ClassSessionResponse, ClassSessionUpdate
from app.schemas.admin import (
    AdminActivityLogResponse,
    AdminMetricsResponse,
    AdminMonthlyKpiResponse,
    AdminPlatformOverviewResponse,
    AdminRegistrationWaitlistResponse,
    AdminRegistrationWaitlistStatusUpdate,
    AdminStudentCreateRequest,
    AdminStudentResponse,
    AdminStudentUpdateRequest,
    AdminUserActivityResponse,
    BatchCreateRequest,
    BatchListResponse,
    BatchUpdateRequest,
    ClassInsightsResponse,
    ClassStudentDetailResponse,
    PieSliceResponse,
    RoleInsightItem,
    RoleSplitInsightsResponse,
)
from app.schemas.faculty_batch_roster import (
    BatchDeleteImpactResponse,
    FacultyImportCommitResponse,
    FacultyImportPreviewResponse,
)
from app.services.faculty_batch_import import (
    batch_delete_impact,
    build_batch_template_csv,
    commit_batch_import,
    ensure_batch_code,
    export_batches_csv,
    preview_batch_import,
    sync_seats_filled,
)
from app.services.faculty_student_import import commit_student_import, preview_student_import


def _admin_schema_guard() -> None:
    ensure_admin_api_schema()


router = APIRouter(
    prefix="/admin",
    tags=["Admin"],
    dependencies=[Depends(_admin_schema_guard)],
)

def _log_admin_action(
    db: Session,
    admin_user_id: int,
    action: str,
    target_user_id: int | None = None,
    details: str | None = None,
) -> None:
    db.add(
        AdminActivityLog(
            admin_user_id=admin_user_id,
            target_user_id=target_user_id,
            action=action,
            details=details,
        )
    )


def _to_batch_response(batch: LearningBatch, enrollment_count: int | None = None) -> BatchListResponse:
    return BatchListResponse(
        id=batch.id,
        batch_code=batch.batch_code,
        name=batch.name,
        track=batch.track,
        days=batch.days,
        time_ist=batch.time_ist,
        mode=batch.mode.value,
        mentor_name=batch.mentor.full_name if batch.mentor else None,
        mentor_email=batch.mentor.email if batch.mentor else None,
        start_date=batch.start_date.isoformat(),
        end_date=batch.end_date.isoformat() if batch.end_date else None,
        seats_total=batch.seats_total,
        seats_filled=batch.seats_filled,
        enrollment_count=enrollment_count if enrollment_count is not None else batch.seats_filled,
        is_active=batch.is_active,
        cohort_name=batch.cohort_name,
    )


def _resolve_mentor_user_id(db: Session, mentor_email: str | None, default_user_id: int) -> int:
    if not mentor_email:
        return default_user_id
    mentor = (
        db.query(User)
        .filter(
            func.lower(User.email) == mentor_email.strip().lower(),
            User.role.in_((UserRole.ADMIN, UserRole.SUPER_ADMIN)),
            User.is_active.is_(True),
        )
        .first()
    )
    if mentor is None:
        raise HTTPException(status_code=400, detail=f"mentor_email not found or not an active admin: {mentor_email}")
    return mentor.id


def _ensure_learning_ops_demo_data(db: Session, admin_user: User) -> None:
    has_batches = db.query(LearningBatch.id).first()
    if has_batches:
        return

    student_users = db.query(User).filter(User.role == UserRole.STUDENT).order_by(User.created_at.asc()).limit(8).all()
    if not student_users:
        return

    try:
        _seed_learning_ops_demo_data(db, admin_user, student_users)
    except Exception as exc:
        db.rollback()
        print(f"Warning: learning ops demo seed skipped: {exc}")


def _seed_learning_ops_demo_data(db: Session, admin_user: User, student_users: list[User]) -> None:
    today = date.today()
    batches = [
        LearningBatch(
            batch_code="cohort-a-weekday-evening",
            name="Cohort A - Weekday Evening",
            track="Full Stack + DSA",
            days="Mon-Wed-Fri",
            time_ist="7:00 PM - 9:00 PM",
            mode=BatchMode.ONLINE,
            mentor_user_id=admin_user.id,
            start_date=today + timedelta(days=5),
            seats_total=40,
            seats_filled=min(34, len(student_users)),
            is_active=True,
        ),
        LearningBatch(
            batch_code="cohort-b-weekend-morning",
            name="Cohort B - Weekend Morning",
            track="Data Science + SQL",
            days="Sat-Sun",
            time_ist="10:00 AM - 1:00 PM",
            mode=BatchMode.HYBRID,
            mentor_user_id=admin_user.id,
            start_date=today + timedelta(days=10),
            seats_total=35,
            seats_filled=min(27, len(student_users)),
            is_active=True,
        ),
    ]
    db.add_all(batches)
    db.flush()

    project_statuses = [
        ProjectWorkStatus.NOT_STARTED,
        ProjectWorkStatus.IN_PROGRESS,
        ProjectWorkStatus.SUBMITTED,
        ProjectWorkStatus.REVIEWED,
    ]

    enrollments: list[BatchEnrollment] = []
    for index, student in enumerate(student_users):
        batch = batches[index % len(batches)]
        enrollments.append(
            BatchEnrollment(
                batch_id=batch.id,
                user_id=student.id,
                enrollment_role=EnrollmentRole.STUDENT,
                attendance_pct=max(65, 95 - (index * 4)),
                college_info="Demo Engineering College",
                year_or_grad="3rd Year" if index % 2 == 0 else "Graduated 2024",
                project_title=f"Portfolio Project {index + 1}",
                project_status=project_statuses[index % len(project_statuses)],
            )
        )

    enrollments.append(
        BatchEnrollment(
            batch_id=batches[0].id,
            user_id=admin_user.id,
            enrollment_role=EnrollmentRole.FACULTY,
            attendance_pct=100,
            college_info="Mentor",
            year_or_grad="Faculty",
            project_title="",
            project_status=ProjectWorkStatus.REVIEWED,
        )
    )

    db.add_all(enrollments)
    db.flush()

    _log_admin_action(db, admin_user.id, "learning_ops_seeded", details="Seeded batch demo data")
    db.commit()


@router.get("/students", response_model=list[AdminStudentResponse])
def list_students(
    search: str | None = Query(default=None, min_length=1),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    is_active: bool | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    query = db.query(User)

    if search:
        pattern = f"%{search}%"
        query = query.filter((User.full_name.ilike(pattern)) | (User.email.ilike(pattern)))

    if is_active is not None:
        query = query.filter(User.is_active == is_active)

    users = query.order_by(User.created_at.desc()).offset(skip).limit(limit).all()
    return users


@router.get("/students/{student_id}", response_model=AdminStudentResponse)
def get_student(
    student_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    student = db.query(User).filter(User.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return student


@router.post("/students", response_model=AdminStudentResponse)
def create_student(
    payload: AdminStudentCreateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    role_value = payload.role.lower().strip()
    if role_value not in {UserRole.STUDENT.value, UserRole.ADMIN.value, UserRole.SUPER_ADMIN.value}:
        raise HTTPException(status_code=400, detail="Invalid role")

    user = User(
        email=payload.email,
        full_name=payload.full_name,
        password_hash=get_password_hash(payload.password),
        role=UserRole(role_value),
        xp_points=payload.xp_points,
        streak_days=payload.streak_days,
        credit_balance=payload.credit_balance,
        selected_role_id=payload.selected_role_id,
        cohort_name=payload.cohort_name,
        batch_name=payload.batch_name,
        is_active=payload.is_active,
    )

    db.add(user)
    db.flush()
    _log_admin_action(
        db,
        admin_user_id=admin_user.id,
        action="student_created",
        target_user_id=user.id,
        details=f"Created user {user.email} with role {user.role.value}",
    )
    db.commit()
    db.refresh(user)
    return user


@router.patch("/students/{student_id}", response_model=AdminStudentResponse)
def update_student(
    student_id: int,
    payload: AdminStudentUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    student = db.query(User).filter(User.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    updates = payload.model_dump(exclude_unset=True)

    if "role" in updates and updates["role"] is not None:
        role_value = updates["role"].lower().strip()
        if role_value not in {UserRole.STUDENT.value, UserRole.ADMIN.value, UserRole.SUPER_ADMIN.value}:
            raise HTTPException(status_code=400, detail="Invalid role")
        student.role = UserRole(role_value)

    changed_fields: list[str] = []

    for field_name in [
        "full_name",
        "xp_points",
        "streak_days",
        "credit_balance",
        "selected_role_id",
        "cohort_name",
        "batch_name",
        "is_active",
    ]:
        if field_name in updates:
            setattr(student, field_name, updates[field_name])
            changed_fields.append(field_name)

    if "role" in updates and updates["role"] is not None:
        changed_fields.append("role")

    db.add(student)
    _log_admin_action(
        db,
        admin_user_id=admin_user.id,
        action="student_updated",
        target_user_id=student.id,
        details=f"Updated fields: {', '.join(changed_fields)}" if changed_fields else "No-op update",
    )
    db.commit()
    db.refresh(student)
    return student


@router.get("/metrics", response_model=AdminMetricsResponse)
def get_metrics(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    total_students = db.query(User).filter(User.role == UserRole.STUDENT).count()
    total_admins = db.query(User).filter(
        or_(User.role == UserRole.ADMIN, User.role == UserRole.SUPER_ADMIN)
    ).count()
    active_students = db.query(User).filter(User.role == UserRole.STUDENT, User.is_active.is_(True)).count()
    inactive_students = db.query(User).filter(User.role == UserRole.STUDENT, User.is_active.is_(False)).count()

    average_credits = db.query(func.avg(User.credit_balance)).scalar() or 0
    average_xp_points = db.query(func.avg(User.xp_points)).scalar() or 0

    return AdminMetricsResponse(
        total_students=total_students,
        total_admins=total_admins,
        active_students=active_students,
        inactive_students=inactive_students,
        average_credits=round(float(average_credits), 2),
        average_xp_points=round(float(average_xp_points), 2),
    )


@router.get("/kpis/monthly", response_model=AdminMonthlyKpiResponse)
def get_monthly_kpis(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    _ensure_learning_ops_demo_data(db, admin_user)

    today = date.today()
    month_start = today.replace(day=1)
    next_month_start = (month_start.replace(day=28) + timedelta(days=4)).replace(day=1)
    month_start_dt = datetime.combine(month_start, time.min)
    next_month_start_dt = datetime.combine(next_month_start, time.min)

    total_enrolled_students = (
        db.query(BatchEnrollment)
        .filter(BatchEnrollment.enrollment_role == EnrollmentRole.STUDENT)
        .count()
    )

    enquiries_this_month = (
        db.query(User)
        .filter(
            User.role == UserRole.STUDENT,
            User.created_at >= month_start_dt,
            User.created_at < next_month_start_dt,
        )
        .count()
    )

    classes_starting_this_month = (
        db.query(LearningBatch)
        .filter(
            LearningBatch.start_date >= month_start,
            LearningBatch.start_date < next_month_start,
        )
        .count()
    )

    all_batches = db.query(LearningBatch).all()
    classes_completing_this_month = 0
    active_classes_running = 0
    for batch in all_batches:
        estimated_end_date = batch.start_date + timedelta(days=120)
        if month_start <= estimated_end_date < next_month_start:
            classes_completing_this_month += 1
        if batch.start_date <= today <= estimated_end_date:
            active_classes_running += 1

    open_jobs = db.query(JobPost).filter(JobPost.status == JobPostStatus.OPEN).count()

    hires_this_month = (
        db.query(JobApplication)
        .filter(
            JobApplication.status == JobApplicationStatus.HIRED,
            JobApplication.created_at >= month_start_dt,
            JobApplication.created_at < next_month_start_dt,
        )
        .count()
    )

    return AdminMonthlyKpiResponse(
        month_label=today.strftime("%B %Y"),
        total_enrolled_students=total_enrolled_students,
        enquiries_this_month=enquiries_this_month,
        classes_starting_this_month=classes_starting_this_month,
        classes_completing_this_month=classes_completing_this_month,
        active_classes_running=active_classes_running,
        open_jobs=open_jobs,
        hires_this_month=hires_this_month,
    )


@router.get("/activity", response_model=list[AdminActivityLogResponse])
def get_admin_activity(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return (
        db.query(AdminActivityLog)
        .order_by(AdminActivityLog.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get("/batches", response_model=list[BatchListResponse])
def list_batches(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    _ensure_learning_ops_demo_data(db, admin_user)
    batches = db.query(LearningBatch).order_by(LearningBatch.start_date.asc(), LearningBatch.id.asc()).all()
    out: list[BatchListResponse] = []
    for batch in batches:
        enrollment_count = (
            db.query(func.count(BatchEnrollment.id)).filter(BatchEnrollment.batch_id == batch.id).scalar() or 0
        )
        out.append(_to_batch_response(batch, enrollment_count=int(enrollment_count)))
    return out


@router.get("/batches/template")
def download_batch_template(_: User = Depends(require_admin)):
    content = build_batch_template_csv()
    return Response(
        content=content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=batch_catalog_template.csv"},
    )


@router.get("/batches/export")
def export_batches_endpoint(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    content = export_batches_csv(db)
    return Response(
        content=content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=batch_catalog_export.csv"},
    )


@router.post("/batches/import/preview", response_model=FacultyImportPreviewResponse)
async def batch_import_preview(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    raw = await file.read()
    filename = file.filename or "batch_catalog.csv"
    try:
        return preview_batch_import(
            db,
            raw=raw,
            filename=filename,
            uploaded_by_user_id=admin_user.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/batches/import/commit", response_model=FacultyImportCommitResponse)
async def batch_import_commit(
    file: UploadFile = File(...),
    preview_token: str = Form(...),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    raw = await file.read()
    filename = file.filename or "batch_catalog.csv"
    try:
        result = commit_batch_import(
            db,
            raw=raw,
            filename=filename,
            preview_token=preview_token,
            uploaded_by=admin_user,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    _log_admin_action(
        db,
        admin_user.id,
        "batch_import_commit",
        details=f"job={result.import_job_id} inserted={result.inserted} updated={result.updated}",
    )
    db.commit()
    return result


@router.post("/students/import/preview", response_model=FacultyImportPreviewResponse)
async def student_import_preview(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    raw = await file.read()
    filename = file.filename or "student_batch.csv"
    try:
        return preview_student_import(
            db,
            raw=raw,
            filename=filename,
            uploaded_by_user_id=admin_user.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/students/import/commit", response_model=FacultyImportCommitResponse)
async def student_import_commit(
    file: UploadFile = File(...),
    preview_token: str = Form(...),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_super_admin),
):
    raw = await file.read()
    filename = file.filename or "student_batch.csv"
    try:
        result = commit_student_import(
            db,
            raw=raw,
            filename=filename,
            preview_token=preview_token,
            uploaded_by=admin_user,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    _log_admin_action(
        db,
        admin_user.id,
        "student_import_commit",
        details=f"job={result.import_job_id} inserted={result.inserted} updated={result.updated}",
    )
    db.commit()
    return result


@router.get("/batches/{batch_id}/delete-impact", response_model=BatchDeleteImpactResponse)
def get_batch_delete_impact(
    batch_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    batch = db.query(LearningBatch).filter(LearningBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    return batch_delete_impact(db, batch)


@router.get("/batches/{batch_id}/insights", response_model=ClassInsightsResponse)
def get_batch_insights(
    batch_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    _ensure_learning_ops_demo_data(db, admin_user)
    batch = db.query(LearningBatch).filter(LearningBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")

    enrollments = (
        db.query(BatchEnrollment)
        .filter(BatchEnrollment.batch_id == batch_id)
        .order_by(BatchEnrollment.created_at.asc())
        .all()
    )

    students: list[ClassStudentDetailResponse] = []
    attendance_buckets = {"High (>=85%)": 0, "Medium (70-84%)": 0, "Low (<70%)": 0}
    project_buckets: dict[str, int] = {}

    for enrollment in enrollments:
        user = db.query(User).filter(User.id == enrollment.user_id).first()
        full_name = user.full_name if user else "Unknown"
        students.append(
            ClassStudentDetailResponse(
                user_id=enrollment.user_id,
                full_name=full_name,
                enrollment_role=enrollment.enrollment_role.value,
                college_info=enrollment.college_info,
                year_or_grad=enrollment.year_or_grad,
                attendance_pct=enrollment.attendance_pct,
                project_title=enrollment.project_title,
                project_status=enrollment.project_status.value,
            )
        )

        if enrollment.enrollment_role == EnrollmentRole.STUDENT:
            if enrollment.attendance_pct >= 85:
                attendance_buckets["High (>=85%)"] += 1
            elif enrollment.attendance_pct >= 70:
                attendance_buckets["Medium (70-84%)"] += 1
            else:
                attendance_buckets["Low (<70%)"] += 1

            label = enrollment.project_status.value.replace("_", " ").title()
            project_buckets[label] = project_buckets.get(label, 0) + 1

    attendance_pie = [PieSliceResponse(label=label, value=value) for label, value in attendance_buckets.items() if value > 0]
    project_status_pie = [PieSliceResponse(label=label, value=value) for label, value in project_buckets.items() if value > 0]

    return ClassInsightsResponse(
        batch=_to_batch_response(batch),
        attendance_pie=attendance_pie,
        project_status_pie=project_status_pie,
        students=students,
    )


@router.get("/role-split-insights", response_model=RoleSplitInsightsResponse)
def get_role_split_insights(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    _ensure_learning_ops_demo_data(db, admin_user)

    total_students = db.query(User).filter(User.role == UserRole.STUDENT).count()
    active_students = db.query(User).filter(User.role == UserRole.STUDENT, User.is_active.is_(True)).count()
    open_jobs = db.query(JobPost).filter(JobPost.status == JobPostStatus.OPEN).count()
    hired_count = db.query(JobApplication).filter(JobApplication.status == JobApplicationStatus.HIRED).count()

    faculty_count = (
        db.query(BatchEnrollment)
        .filter(BatchEnrollment.enrollment_role == EnrollmentRole.FACULTY)
        .count()
    )
    total_batches = db.query(LearningBatch).count()
    avg_attendance = db.query(func.avg(BatchEnrollment.attendance_pct)).filter(BatchEnrollment.enrollment_role == EnrollmentRole.STUDENT).scalar() or 0
    projects_reviewed = db.query(BatchEnrollment).filter(BatchEnrollment.project_status == ProjectWorkStatus.REVIEWED).count()

    return RoleSplitInsightsResponse(
        student_insights=[
            RoleInsightItem(label="Total Students", value=total_students),
            RoleInsightItem(label="Active Students", value=active_students),
            RoleInsightItem(label="Open Jobs", value=open_jobs),
            RoleInsightItem(label="Students Hired", value=hired_count),
        ],
        faculty_insights=[
            RoleInsightItem(label="Faculty Mapped", value=faculty_count),
            RoleInsightItem(label="Total Batches", value=total_batches),
            RoleInsightItem(label="Avg Attendance %", value=round(float(avg_attendance))),
            RoleInsightItem(label="Projects Reviewed", value=projects_reviewed),
        ],
    )


@router.get("/registration-waitlist", response_model=list[AdminRegistrationWaitlistResponse])
def list_registration_waitlist(
    status: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    query = db.query(RegistrationWaitlist)
    if status:
        normalized = status.strip().lower()
        if normalized not in {"pending", "approved", "rejected"}:
            raise HTTPException(status_code=400, detail="Invalid status filter")
        query = query.filter(RegistrationWaitlist.status == normalized)

    return (
        query.order_by(RegistrationWaitlist.last_attempted_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.patch("/registration-waitlist/{entry_id}", response_model=AdminRegistrationWaitlistResponse)
def update_registration_waitlist_status(
    entry_id: int,
    payload: AdminRegistrationWaitlistStatusUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    entry = db.query(RegistrationWaitlist).filter(RegistrationWaitlist.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Waitlist entry not found")

    old_status = entry.status
    new_status = payload.status.strip().lower()
    entry.status = new_status
    db.add(entry)

    linked_user = db.query(User).filter(User.email == entry.email).first()
    if linked_user:
        if new_status == "approved" and not linked_user.is_active:
            linked_user.is_active = True
            db.add(linked_user)
        elif new_status == "rejected" and linked_user.is_active and linked_user.role not in (
            UserRole.ADMIN,
            UserRole.SUPER_ADMIN,
        ):
            linked_user.is_active = False
            db.add(linked_user)

    _log_admin_action(
        db,
        admin_user_id=admin_user.id,
        action="waitlist_status_updated",
        details=f"{entry.email}: {old_status} -> {new_status}",
    )
    db.commit()
    db.refresh(entry)
    return entry


@router.get("/user-activity", response_model=list[AdminUserActivityResponse])
def list_user_activity(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    return (
        db.query(UserActivityLog)
        .order_by(UserActivityLog.occurred_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


# ---------------------------------------------------------------------------
# Platform overview
# ---------------------------------------------------------------------------

@router.get("/overview", response_model=AdminPlatformOverviewResponse)
def get_platform_overview(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    today = date.today()

    total_users = db.query(User).count()
    active_users = db.query(User).filter(User.is_active.is_(True)).count()
    total_admins = db.query(User).filter(
        or_(User.role == UserRole.ADMIN, User.role == UserRole.SUPER_ADMIN)
    ).count()

    total_batches = db.query(LearningBatch).count()
    active_batches = 0
    for batch in db.query(LearningBatch).all():
        if batch.start_date <= today <= batch.start_date + timedelta(days=120):
            active_batches += 1

    total_jobs_open = db.query(JobPost).filter(JobPost.status == JobPostStatus.OPEN).count()
    total_jobs_closed = db.query(JobPost).filter(JobPost.status == JobPostStatus.CLOSED).count()
    total_job_applications = db.query(JobApplication).count()
    total_hires = db.query(JobApplication).filter(JobApplication.status == JobApplicationStatus.HIRED).count()

    try:
        catalog_quizzes = db.query(QuizCatalog).count()
    except Exception:
        catalog_quizzes = 0
    try:
        catalog_projects = db.query(ProjectCatalog).count()
    except Exception:
        catalog_projects = 0

    waitlist_pending = 0
    waitlist_approved = 0
    waitlist_rejected = 0
    try:
        waitlist_pending = db.query(RegistrationWaitlist).filter(RegistrationWaitlist.status == "pending").count()
        waitlist_approved = db.query(RegistrationWaitlist).filter(RegistrationWaitlist.status == "approved").count()
        waitlist_rejected = db.query(RegistrationWaitlist).filter(RegistrationWaitlist.status == "rejected").count()
    except Exception:
        db.rollback()

    return AdminPlatformOverviewResponse(
        total_users=total_users,
        active_users=active_users,
        total_admins=total_admins,
        total_batches=total_batches,
        active_batches=active_batches,
        total_jobs_open=total_jobs_open,
        total_jobs_closed=total_jobs_closed,
        total_job_applications=total_job_applications,
        total_hires=total_hires,
        catalog_quizzes=catalog_quizzes,
        catalog_projects=catalog_projects,
        waitlist_pending=waitlist_pending,
        waitlist_approved=waitlist_approved,
        waitlist_rejected=waitlist_rejected,
    )


# ---------------------------------------------------------------------------
# Batch CRUD
# ---------------------------------------------------------------------------

@router.post("/batches", response_model=BatchListResponse)
def create_batch(
    payload: BatchCreateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        start = date.fromisoformat(payload.start_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid start_date (use YYYY-MM-DD)")

    end: date | None = None
    if payload.end_date:
        try:
            end = date.fromisoformat(payload.end_date)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date (use YYYY-MM-DD)")
        if end < start:
            raise HTTPException(status_code=400, detail="end_date must be >= start_date")

    try:
        batch_code = ensure_batch_code(db, payload.name, payload.batch_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    mentor_user_id = _resolve_mentor_user_id(db, payload.mentor_email, admin_user.id)
    batch = LearningBatch(
        batch_code=batch_code,
        name=payload.name,
        track=payload.track,
        days=payload.days,
        time_ist=payload.time_ist,
        mode=BatchMode(payload.mode),
        mentor_user_id=mentor_user_id,
        start_date=start,
        end_date=end,
        seats_total=payload.seats_total,
        seats_filled=0,
        is_active=True,
        cohort_name=payload.cohort_name,
    )
    db.add(batch)
    db.flush()
    _log_admin_action(db, admin_user.id, "batch_created", details=f"Created batch {batch.batch_code}")
    db.commit()
    db.refresh(batch)
    return _to_batch_response(batch, enrollment_count=0)


@router.patch("/batches/{batch_id}", response_model=BatchListResponse)
def update_batch(
    batch_id: int,
    payload: BatchUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    batch = db.query(LearningBatch).filter(LearningBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")

    updates = payload.model_dump(exclude_unset=True)
    changed: list[str] = []

    if "mentor_email" in updates:
        mentor_email = updates.pop("mentor_email")
        batch.mentor_user_id = _resolve_mentor_user_id(db, mentor_email, admin_user.id)
        changed.append("mentor_email")

    if "mode" in updates and updates["mode"] is not None:
        batch.mode = BatchMode(updates.pop("mode"))
        changed.append("mode")

    if "start_date" in updates and updates["start_date"] is not None:
        try:
            batch.start_date = date.fromisoformat(updates.pop("start_date"))
            changed.append("start_date")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date (use YYYY-MM-DD)")

    if "end_date" in updates:
        end_raw = updates.pop("end_date")
        if end_raw is None or end_raw == "":
            batch.end_date = None
        else:
            try:
                batch.end_date = date.fromisoformat(end_raw)
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid end_date (use YYYY-MM-DD)")
        changed.append("end_date")

    if "seats_total" in updates and updates["seats_total"] is not None:
        seats_total = updates.pop("seats_total")
        active_count = (
            db.query(func.count(BatchEnrollment.id))
            .filter(
                BatchEnrollment.batch_id == batch.id,
                BatchEnrollment.status.in_(("active", "invited")),
            )
            .scalar()
            or 0
        )
        if seats_total < int(active_count):
            raise HTTPException(
                status_code=400,
                detail="seats_total cannot be below active enrollment count",
            )
        batch.seats_total = seats_total
        changed.append("seats_total")

    for field, value in updates.items():
        if value is not None or field in {"cohort_name", "is_active"}:
            setattr(batch, field, value)
            changed.append(field)

    if batch.end_date and batch.start_date and batch.end_date < batch.start_date:
        raise HTTPException(status_code=400, detail="end_date must be >= start_date")

    sync_seats_filled(db, batch)
    db.add(batch)
    _log_admin_action(db, admin_user.id, "batch_updated", details=f"Updated batch {batch.batch_code}: {', '.join(changed)}")
    db.commit()
    db.refresh(batch)
    enrollment_count = (
        db.query(func.count(BatchEnrollment.id)).filter(BatchEnrollment.batch_id == batch.id).scalar() or 0
    )
    return _to_batch_response(batch, enrollment_count=int(enrollment_count))


@router.delete("/batches/{batch_id}")
def delete_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    batch = db.query(LearningBatch).filter(LearningBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")

    impact = batch_delete_impact(db, batch)
    if not impact.delete_allowed:
        # Contract: gate hard DELETE → archive when history exists
        if not batch.is_active:
            return {
                "detail": f"Batch '{batch.batch_code}' already archived",
                "batch_code": batch.batch_code,
                "action": "archive",
                "delete_allowed": False,
                "blocking_reasons": impact.blocking_reasons,
            }
        batch.is_active = False
        _log_admin_action(
            db,
            admin_user.id,
            "batch_archived",
            details=f"Archived batch {batch.batch_code} (hard delete blocked)",
        )
        db.commit()
        return {
            "detail": f"Batch '{batch.batch_code}' archived (hard delete blocked)",
            "batch_code": batch.batch_code,
            "action": "archive",
            "delete_allowed": False,
            "blocking_reasons": impact.blocking_reasons,
            "recommended_action": "archive",
        }

    code = batch.batch_code
    db.delete(batch)
    _log_admin_action(db, admin_user.id, "batch_deleted", details=f"Deleted batch {code}")
    db.commit()
    return {
        "detail": f"Batch '{code}' deleted",
        "batch_code": code,
        "action": "delete",
        "delete_allowed": True,
    }


# ---------------------------------------------------------------------------
# Student delete
# ---------------------------------------------------------------------------

@router.delete("/students/{student_id}")
def delete_student(
    student_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    student = db.query(User).filter(User.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if student.id == admin_user.id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")

    email = student.email
    student.is_active = False
    db.add(student)
    _log_admin_action(db, admin_user.id, "student_deactivated", target_user_id=student.id, details=f"Deactivated {email}")
    db.commit()
    return {"detail": f"Student '{email}' deactivated"}


# ---------------------------------------------------------------------------
# Class session management
# ---------------------------------------------------------------------------

@router.post("/batches/{batch_id}/sessions", response_model=ClassSessionResponse, status_code=201)
def create_session(
    batch_id: int,
    payload: ClassSessionCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    batch = db.query(LearningBatch).filter(LearningBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    session = ClassSession(
        batch_id=batch_id,
        title=payload.title,
        topic=payload.topic,
        session_date=payload.session_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        status=ClassSessionStatus.SCHEDULED,
        created_by_user_id=admin_user.id,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.get("/batches/{batch_id}/sessions", response_model=list[ClassSessionResponse])
def list_sessions(
    batch_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return (
        db.query(ClassSession)
        .filter(ClassSession.batch_id == batch_id)
        .order_by(ClassSession.session_date.asc(), ClassSession.start_time.asc())
        .all()
    )


@router.patch("/sessions/{session_id}", response_model=ClassSessionResponse)
def update_session(
    session_id: int,
    payload: ClassSessionUpdate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    session = db.query(ClassSession).filter(ClassSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    for field in ("title", "topic", "session_date", "start_time", "end_time"):
        val = getattr(payload, field, None)
        if val is not None:
            setattr(session, field, val)
    if payload.status is not None:
        try:
            session.status = ClassSessionStatus(payload.status)
        except ValueError:
            raise HTTPException(status_code=422, detail=f"Invalid status: {payload.status}")
    db.commit()
    db.refresh(session)
    return session


@router.delete("/sessions/{session_id}", status_code=204)
def delete_session(
    session_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    session = db.query(ClassSession).filter(ClassSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    db.delete(session)
    db.commit()


@router.post("/quiz-bank/import", response_model=QuizBankImportResult)
async def import_quiz_bank(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    raw = await file.read()
    filename = (file.filename or "quiz-bank.csv").strip().lower()
    if not filename.endswith((".csv", ".xlsx", ".xls")):
        return JSONResponse(
            status_code=400,
            content=QuizBankImportResult(
                inserted=0,
                rejected=1,
                errors=[QuizBankRowError(row=0, detail="Upload a .csv or .xlsx quiz bank file")],
            ).model_dump(mode="json"),
        )

    try:
        rows = parse_quiz_bank_file(raw, filename)
    except ValueError as exc:
        return JSONResponse(
            status_code=400,
            content=QuizBankImportResult(
                inserted=0,
                rejected=1,
                errors=[QuizBankRowError(row=0, detail=str(exc))],
            ).model_dump(mode="json"),
        )

    result = import_quiz_bank_rows(db, rows)
    if result.inserted:
        _log_admin_action(
            db,
            admin_user.id,
            "quiz_bank_imported",
            details=f"Quiz bank import: {result.inserted} questions inserted, {result.rejected} rejected",
        )
    return result
