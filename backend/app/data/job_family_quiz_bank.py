"""MCQ banks for job-family quiz packs (rules-generated, no LLM).

Each role_id maps to a list of question dicts used by generate_job_family_quiz_packs.
"""

from __future__ import annotations

from typing import Any

Question = dict[str, Any]


def _mcq(
    skill: str,
    difficulty: str,
    question: str,
    a: str,
    b: str,
    c: str,
    d: str,
    correct: str,
    explanation: str,
) -> Question:
    return {
        "question_type": "MCQ",
        "skill_tag": skill,
        "difficulty": difficulty,
        "question": question,
        "option_a": a,
        "option_b": b,
        "option_c": c,
        "option_d": d,
        "correct_option": correct,
        "explanation": explanation,
    }


def _scenario(
    skill: str,
    difficulty: str,
    question: str,
    a: str,
    b: str,
    c: str,
    d: str,
    correct: str,
    explanation: str,
) -> Question:
    q = _mcq(skill, difficulty, question, a, b, c, d, correct, explanation)
    q["question_type"] = "SCENARIO"
    return q


# ---------------------------------------------------------------------------
# Per-role banks (5–7 questions each)
# ---------------------------------------------------------------------------

ROLE_QUIZ_BANKS: dict[str, list[Question]] = {
    "ROLE_JAVA_BACKEND": [
        _mcq("java-oop", "easy", "Which OOP principle hides internal state behind methods?", "Encapsulation", "Inheritance", "Polymorphism", "Abstraction", "A", "Encapsulation restricts direct field access and exposes controlled APIs."),
        _mcq("java-collections", "easy", "Which interface preserves order and allows duplicates?", "Set", "Map", "List", "Queue", "C", "List keeps insertion order and allows duplicates."),
        _mcq("spring-boot", "medium", "Which annotation marks a Spring REST controller?", "@Service", "@Repository", "@RestController", "@Component", "C", "@RestController returns response bodies (usually JSON) from handlers."),
        _mcq("rest-api", "medium", "Which HTTP method is idempotent for full resource replace?", "POST", "PUT", "PATCH", "CONNECT", "B", "PUT replaces the whole resource and is idempotent."),
        _mcq("sql-basics", "easy", "Which SQL clause filters rows before aggregation?", "HAVING", "WHERE", "GROUP BY", "ORDER BY", "B", "WHERE filters rows; HAVING filters groups after aggregation."),
        _scenario("debugging", "medium", "A REST endpoint returns 500 only for large payloads. First step?", "Increase heap blindly", "Reproduce with logs and a sample payload", "Disable auth", "Change DB vendor", "B", "Reproduce and read logs before changing infrastructure."),
    ],
    "ROLE_PYTHON_DEV": [
        _mcq("python-basics", "easy", "Which type is mutable?", "tuple", "str", "list", "frozenset", "C", "Lists are mutable; tuples/strings/frozensets are not."),
        _mcq("python-oop", "easy", "What does __init__ define?", "Class destructor", "Instance constructor/initializer", "Module entrypoint", "Package marker", "B", "__init__ initializes a new instance."),
        _mcq("fastapi", "medium", "Which FastAPI parameter injects a path variable /items/{item_id}?", "Body", "Query", "Path", "Header", "C", "Path parameters map to path segments."),
        _mcq("python-errors", "medium", "Best way to handle an expected missing key in a dict?", "Bare except", "dict[key]", "dict.get(key) or KeyError handling", "eval", "C", "Use .get or catch KeyError for expected misses."),
        _mcq("testing", "easy", "Which tool is the standard Python unit-test runner in many projects?", "pytest", "npm test", "junit", "mocha", "A", "pytest is the common Python test runner."),
        _scenario("debugging", "medium", "Script works locally but fails in CI on imports. Likely cause?", "CPU too slow", "Missing dependency in requirements", "Wrong keyboard layout", "Disable tests", "B", "CI often misses a package declared only in local env."),
    ],
    "ROLE_DATA_ANALYST": [
        _mcq("sql-select", "easy", "Which clause removes duplicate rows from a result?", "UNIQUE", "DISTINCT", "GROUP", "FILTER", "B", "DISTINCT returns unique rows."),
        _mcq("sql-joins", "medium", "LEFT JOIN returns:", "Only matching rows", "All left rows, matches from right or NULL", "All right rows only", "Cartesian product only", "B", "LEFT JOIN keeps every left row."),
        _mcq("sql-agg", "easy", "Which function counts non-NULL values in a column?", "SUM", "COUNT", "AVG", "MAX", "B", "COUNT(column) ignores NULLs."),
        _mcq("excel-basics", "easy", "Which Excel feature summarizes with drag-and-drop fields?", "VLOOKUP", "Pivot Table", "Flash Fill", "Sparklines", "B", "Pivot Tables aggregate dimensions and measures."),
        _mcq("stats-basics", "medium", "Mean vs median for skewed salary data — prefer?", "Mean only", "Median (more robust to outliers)", "Mode of IDs", "Max salary", "B", "Median is robust when outliers skew the mean."),
        _scenario("data-quality", "medium", "Dashboard totals disagree with finance. First check?", "Delete rows randomly", "Reconcile filters, grain, and join keys", "Change chart colors", "Export to PDF", "B", "Most mismatches are grain/filter/join issues."),
    ],
    "ROLE_POWERBI_ANALYST": [
        _mcq("powerbi-model", "easy", "Best practice for fact vs dimension?", "All in one flat table always", "Star schema: facts + dimensions", "Only Excel sheets", "No relationships", "B", "Star schema keeps models clear and performant."),
        _mcq("dax-basics", "medium", "CALCULATE is mainly used to:", "Import CSV", "Modify filter context for an expression", "Create visuals", "Publish apps", "B", "CALCULATE evaluates an expression under modified filters."),
        _mcq("powerbi-refresh", "easy", "Scheduled refresh runs where for Pro?", "Only desktop", "Power BI service", "OneDrive only", "SQL Agent only", "B", "Service schedules refresh for published datasets."),
        _mcq("powerbi-viz", "easy", "Which visual is best for part-to-whole %?", "Line chart", "Pie/donut (few categories)", "Scatter", "Map", "B", "Pie/donut works for few clear parts of a whole."),
        _mcq("dax-filter", "medium", "ALL(table) inside CALCULATE typically:", "Adds filters", "Removes filters from that table", "Sorts rows", "Creates measures", "B", "ALL clears filter context on the referenced columns/table."),
        _scenario("modeling", "medium", "Many-to-many between products and stores blows up totals. Fix?", "Ignore it", "Use a bridge table or proper cardinality", "Hide all measures", "Delete dimensions", "B", "Resolve cardinality with modeling, not by hiding numbers."),
    ],
    "ROLE_FRONTEND_REACT": [
        _mcq("react-basics", "easy", "What does useState return?", "Only the state value", "State value and a setter", "A DOM node", "A Redux store", "B", "useState returns [value, setValue]."),
        _mcq("react-effects", "medium", "useEffect with [] dependency runs:", "Every render", "Once after mount (and cleanup on unmount)", "Never", "Only on unmount", "B", "Empty deps ≈ mount effect."),
        _mcq("js-basics", "easy", "const prevents:", "Object property mutation always", "Rebinding the variable", "Async code", "Imports", "B", "const fixes the binding; object contents can still change."),
        _mcq("html-a11y", "easy", "Buttons for actions should be:", "<div onClick>", "<button> or role=button with keyboard support", "<span>", "Plain text", "B", "Native buttons are keyboard and screen-reader friendly."),
        _mcq("css-layout", "medium", "Flexbox main axis is controlled by:", "z-index", "flex-direction", "opacity", "position:fixed only", "B", "flex-direction sets the main axis."),
        _scenario("debugging", "medium", "UI shows stale data after navigate back. Likely?", "CSS bug only", "State not reset / cache not invalidated", "Wrong font", "HTTPS cert", "B", "Stale UI usually means state/cache lifecycle issues."),
    ],
    "ROLE_FULLSTACK_WEB": [
        _mcq("http", "easy", "Idempotent method typically used to fetch a resource?", "POST", "GET", "CONNECT", "PATCH", "B", "GET retrieves without side effects and is idempotent."),
        _mcq("auth", "medium", "JWT access tokens should usually be stored:", "In public Git", "Securely (httpOnly cookie or careful memory strategy)", "In URL query", "In CSS", "B", "Avoid leaking tokens via URLs or public repos."),
        _mcq("db", "easy", "Primary key purpose?", "Styling", "Uniquely identify a row", "Sort CSS", "Cache images", "B", "PKs uniquely identify records."),
        _mcq("api-design", "medium", "REST collection create usually uses:", "GET /items", "POST /items", "DELETE /", "HEAD /health only", "B", "POST creates a new collection member."),
        _mcq("react-basics", "easy", "Keys in lists help React:", "Style CSS", "Reconcile list items efficiently", "Call APIs", "Set cookies", "B", "Stable keys help reconciliation."),
        _scenario("debugging", "medium", "Frontend 401 after deploy but login works. Check?", "Font size", "Token cookie domain/path or CORS credentials", "SQL index", "Image CDN", "B", "Auth failures after deploy are often cookie/CORS config."),
    ],
    "ROLE_QA_TESTING": [
        _mcq("testing-basics", "easy", "Unit tests mainly verify:", "Whole system in prod", "Small units in isolation", "Marketing copy", "Server billing", "B", "Unit tests target isolated functions/classes."),
        _mcq("testing-types", "medium", "End-to-end tests validate:", "Only CSS", "Full user flows across the stack", "Only DB indexes", "Only linters", "B", "E2E covers real user journeys."),
        _mcq("bug-report", "easy", "A good bug report includes:", "Only 'broken'", "Steps, expected vs actual, environment", "Emoji only", "Password dump", "B", "Repro steps make bugs actionable."),
        _mcq("automation", "medium", "Flaky tests should be:", "Ignored forever", "Investigated (timing, data, isolation)", "Deleted always", "Run once a year", "B", "Flakes erode trust; fix root causes."),
        _mcq("api-testing", "easy", "Status 404 means:", "OK", "Not Found", "Server error", "Redirect", "B", "404 = resource not found."),
        _scenario("qa-process", "medium", "Critical bug found day-of-release. Best action?", "Hide it", "Report severity, impact, and release risk to stakeholders", "Ship silently", "Delete tests", "B", "Transparent risk communication is the job."),
    ],
    "ROLE_DATA_ENGINEER": [
        _mcq("etl", "easy", "ETL stands for:", "Extract Transform Load", "Edit Table Later", "Encode Transfer List", "Event Time Lock", "A", "Classic pipeline pattern: extract → transform → load."),
        _mcq("sql-window", "medium", "ROW_NUMBER() is a:", "DDL command", "Window function", "Join type", "Index hint", "B", "Window functions compute over partitions."),
        _mcq("warehousing", "easy", "Fact tables typically store:", "Only UI colors", "Measures/events at a grain", "CSS files", "JWT secrets", "B", "Facts hold measurable events."),
        _mcq("pipelines", "medium", "Idempotent pipeline means:", "Runs once ever", "Re-running yields same correct result", "Never logs", "Skips QA", "B", "Safe re-runs avoid duplicate/corrupt loads."),
        _mcq("data-quality", "easy", "Null spikes after a deploy suggest:", "Ignore", "Upstream schema/contract break", "Buy more monitors only", "Delete warehouse", "B", "Sudden nulls often mean schema drift."),
        _scenario("ops", "medium", "Job failed at 3am; morning dashboards empty. First?", "Rewrite warehouse", "Check pipeline logs, late arrival, and dependencies", "Email all users jokes", "Drop tables", "B", "Start with observability and dependency health."),
    ],
    "ROLE_ML_AI": [
        _mcq("ml-basics", "easy", "Supervised learning uses:", "No labels", "Labeled examples", "Only clustering", "Only GANs", "B", "Supervised models learn from labeled data."),
        _mcq("ml-metrics", "medium", "For imbalanced fraud detection, prefer besides accuracy:", "Always accuracy only", "Precision/recall/F1 or AUC", "File size", "CPU brand", "B", "Accuracy can mislead on imbalanced classes."),
        _mcq("ml-split", "easy", "Train/validation/test split helps:", "Style notebooks", "Estimate generalization and tune safely", "Hide leaks forever", "Skip cleaning", "B", "Held-out sets estimate real performance."),
        _mcq("feature-eng", "medium", "Data leakage means:", "Wi‑Fi issue", "Target info wrongly available at train time", "Lost USB", "Slow GPU", "B", "Leakage inflates metrics unrealistically."),
        _mcq("python-ml", "easy", "Common Python ML library:", "pandas/sklearn ecosystem", "Photoshop", "Excel VBA only", "Figma", "A", "sklearn + pandas are core for classical ML."),
        _scenario("ml-debug", "medium", "Val score great, prod poor. Suspect?", "Perfect model", "Distribution shift or leakage", "Too much logging", "Dark mode", "B", "Train/serving skew and leakage are common."),
    ],
    "ROLE_GEN_AI": [
        _mcq("llm-basics", "easy", "LLM temperature mainly controls:", "Disk size", "Randomness/creativity of sampling", "GPU brand", "HTTP status", "B", "Higher temperature ≈ more random outputs."),
        _mcq("rag", "medium", "RAG retrieves:", "Random tweets only", "External context to ground generation", "CSS themes", "Only passwords", "B", "Retrieval-Augmented Generation grounds answers in documents."),
        _mcq("prompts", "easy", "System prompt typically:", "Sets model behavior/instructions", "Stores SQL tables", "Compiles Java", "Sets DNS", "A", "System messages steer assistant behavior."),
        _mcq("safety", "medium", "User pastes secrets into a prompt. You should:", "Log them publicly", "Avoid storing/logging secrets; redaction policies", "Train forever on them", "Email competitors", "B", "Treat prompts as sensitive input."),
        _mcq("eval", "easy", "Hallucination means:", "Correct citation", "Confident false content", "Fast inference", "Quantization", "B", "Models can invent plausible but false claims."),
        _scenario("genai-prod", "medium", "Chatbot invents refund policy. Mitigation?", "Raise temperature", "Ground with approved docs + refuse when unknown", "Remove all evals", "Disable logging forever", "B", "Grounding and refusal reduce policy hallucinations."),
    ],
    "ROLE_AGENTIC_AI": [
        _mcq("agents", "easy", "An AI agent typically:", "Only static HTML", "Plans/acts with tools toward a goal", "Only CSS", "Only DNS", "B", "Agents use tools and multi-step reasoning."),
        _mcq("tools", "medium", "Tool calling needs:", "Clear schemas and validation", "No arguments", "Silent failures only", "Hardcoded passwords in prompts", "A", "Structured tool schemas prevent bad calls."),
        _mcq("memory", "easy", "Short-term agent memory often is:", "Conversation/state buffer", "GPU firmware", "BIOS", "CDN", "A", "Session state holds recent context."),
        _mcq("safety", "medium", "Agent with shell access should:", "Run any command", "Be sandboxed with allowlists", "Skip logs", "Disable auth", "B", "Least privilege and sandboxing are required."),
        _mcq("evals", "easy", "Agent evals should cover:", "Only happy paths", "Tool failures and policy violations too", "Fonts", "Colors", "B", "Failure modes matter more in agents."),
        _scenario("agent-debug", "medium", "Agent loops calling the same tool. Fix?", "Increase loop forever", "Add stop conditions, budgets, and better planner prompts", "Remove timeouts", "Hide errors", "B", "Budgets and termination conditions stop runaway loops."),
    ],
    "ROLE_IT_SUPPORT": [
        _mcq("support-basics", "easy", "First step in troubleshooting?", "Reimage immediately", "Reproduce and gather symptoms", "Blame user", "Delete tickets", "B", "Understand the problem before big changes."),
        _mcq("networking", "easy", "ping tests:", "CSS", "Basic reachability", "Database indexes", "JWT signing", "B", "ping checks network reachability."),
        _mcq("security", "medium", "User reports phishing email. You should:", "Click links to verify", "Advise not to click; report/quarantine per policy", "Forward widely", "Ignore", "B", "Don't engage phishing; follow incident process."),
        _mcq("tickets", "easy", "Good ticket includes:", "Only 'help'", "Impact, urgency, steps tried, asset info", "Password in title", "Memes", "B", "Context speeds resolution."),
        _mcq("windows", "medium", "ipconfig /flushdns does:", "Formats disk", "Clears local DNS cache", "Creates users", "Installs Python", "B", "Flushes resolver cache."),
        _scenario("support", "medium", "VIP cannot print; others can. Start with?", "Replace all printers", "Check user permissions, default printer, drivers", "Shutdown DC", "Ignore VIP", "B", "Scope to user-specific settings first."),
    ],
    "ROLE_BUSINESS_ANALYST": [
        _mcq("requirements", "easy", "A user story typically follows:", "As a… I want… so that…", "SELECT *", "npm install", "git push --force", "A", "Classic user-story format captures who/what/why."),
        _mcq("process", "medium", "Gap analysis compares:", "Fonts", "Current vs desired state", "CPU vendors", "CDN edges", "B", "Gaps drive change requirements."),
        _mcq("stakeholders", "easy", "RACI 'A' means:", "Informed", "Accountable", "Ignored", "Optional", "B", "Accountable owns the outcome."),
        _mcq("docs", "medium", "Acceptance criteria should be:", "Vague", "Testable and clear", "Secret", "Only emojis", "B", "Testable criteria define done."),
        _mcq("data", "easy", "A KPI is:", "Random metric", "Key performance indicator aligned to goals", "CSS class", "Git branch", "B", "KPIs track outcomes that matter."),
        _scenario("ba", "medium", "Dev says requirement unclear mid-sprint. You:", "Blame QA", "Clarify with stakeholders and update AC", "Ship anyway", "Delete backlog", "B", "Clarify and document; protect delivery quality."),
    ],
    "ROLE_CYBER_SECURITY": [
        _mcq("cia", "easy", "CIA triad stands for:", "Confidentiality Integrity Availability", "CPU IO API", "Cache Index Auth", "Cloud IAM Azure", "A", "Core security properties."),
        _mcq("authn", "medium", "MFA reduces risk of:", "Disk full", "Password-only account takeover", "Slow CSS", "DNS TTL", "B", "Extra factors harden authentication."),
        _mcq("network", "easy", "A firewall primarily:", "Styles pages", "Filters network traffic by policy", "Compiles Java", "Trains models", "B", "Firewalls enforce network policy."),
        _mcq("vuln", "medium", "OWASP Top 10 highlights:", "Fashion trends", "Common web app risks", "GPU brands", "Office jokes", "B", "OWASP catalogs frequent web vulnerabilities."),
        _mcq("ir", "easy", "First incident response priority often:", "Public blog", "Contain and assess impact", "Delete logs", "Ignore alerts", "B", "Containment limits damage."),
        _scenario("soc", "medium", "Alert: many failed logins then success from new country. Action?", "Ignore", "Investigate possible credential compromise", "Disable monitoring", "Share password", "B", "Classic account compromise pattern."),
    ],
    "ROLE_SALESFORCE": [
        _mcq("sf-objects", "easy", "Standard object for customer companies?", "Case", "Account", "Lead only", "Report", "B", "Account represents organizations/customers."),
        _mcq("sf-security", "medium", "OWD controls:", "UI themes", "Baseline record access", "Apex CPU", "CDN", "B", "Organization-Wide Defaults set baseline sharing."),
        _mcq("sf-auto", "easy", "Flow is used to:", "Paint logos", "Automate business processes", "Buy licenses", "Edit DNS", "B", "Flow automates declarative processes."),
        _mcq("apex", "medium", "Apex governor limits exist to:", "Annoy devs", "Protect multi-tenant resources", "Style LWC", "Sort reports", "B", "Limits keep shared orgs stable."),
        _mcq("sf-data", "easy", "Lookup vs master-detail: master-detail means:", "Loose link only", "Tight parent-child with cascade behaviors", "No relationship", "Only emails", "B", "Master-detail is a strong ownership relationship."),
        _scenario("sf", "medium", "Users cannot see Opportunities. Check?", "Apex only", "OWD, sharing rules, profiles/permission sets", "CSS", "DNS", "B", "Visibility is a sharing/security stack issue."),
    ],
    "ROLE_POWER_PLATFORM": [
        _mcq("powerapps", "easy", "Canvas apps are primarily:", "Code-first Java", "Low-code UI apps", "Only SQL Agent", "Kubernetes", "B", "Canvas apps are low-code frontends."),
        _mcq("power-automate", "medium", "Power Automate is best for:", "Drawing", "Workflow automation/integrations", "3D modeling", "BIOS updates", "B", "Flows automate processes across services."),
        _mcq("dataverse", "easy", "Dataverse stores:", "App data in tables", "Only images in Figma", "Git history", "DNS records", "A", "Dataverse is the data platform for PP."),
        _mcq("connectors", "medium", "A connector provides:", "Monitor cables", "Authenticated API actions to a service", "Font packs", "SQL indexes", "B", "Connectors wrap external services."),
        _mcq("security", "easy", "DLP policies help:", "Block risky connector combinations", "Speed CSS", "Compile Java", "Tune GPUs", "A", "Data Loss Prevention governs connector use."),
        _scenario("pp", "medium", "Flow fails on permission to SharePoint. Fix?", "Delete environment", "Check connection account permissions and reauth", "Ignore errors", "Raise temperature", "B", "Most flow auth failures are connection rights."),
    ],
    "ROLE_DYNAMICS_CRM": [
        _mcq("d365", "easy", "Dynamics 365 Customer Engagement focuses on:", "CRM processes (sales/service/marketing)", "Only Photoshop", "Only BIOS", "Only CSS", "A", "CE apps support customer engagement processes."),
        _mcq("d365-security", "medium", "Security roles control:", "Font size", "Privileges on tables/actions", "DNS TTL", "GPU clocks", "B", "Security roles gate data and actions."),
        _mcq("d365-data", "easy", "A Lead typically represents:", "Paid invoice", "Potential customer interest", "SQL index", "CDN edge", "B", "Leads are prospective opportunities."),
        _mcq("plugins", "medium", "Plugins run:", "In browser CSS", "On server for data operations", "Only offline Excel", "Only PowerPoint", "B", "Plugins extend server-side logic."),
        _mcq("solutions", "easy", "Solutions package:", "CRM customizations for ALM", "Random memes", "OS kernels", "Wi‑Fi drivers", "A", "Solutions move customizations between envs."),
        _scenario("d365", "medium", "User cannot assign Cases. Check?", "Monitor color", "Security role privileges on Case", "GPU", "Temperature", "B", "Assignment needs proper privileges."),
    ],
    "ROLE_SERVICENOW": [
        _mcq("snow-basics", "easy", "ServiceNow primarily is:", "ITSM/platform for workflows", "Only a paint app", "Only a game engine", "Only DNS", "A", "ServiceNow is an enterprise workflow platform."),
        _mcq("snow-tables", "medium", "Incidents are stored as:", "CSS files", "Records in tables", "JWT only", "PNGs", "B", "Everything is a record in a table."),
        _mcq("snow-acl", "easy", "ACLs control:", "Record/field access", "Monitor refresh rate", "Git blame", "CDN cache", "A", "Access Control Lists enforce security."),
        _mcq("snow-flow", "medium", "Flow Designer is used for:", "Low-code automation", "Kernel compile", "3D render", "BIOS flash", "A", "Flow Designer builds automations."),
        _mcq("snow-update", "easy", "Update Sets capture:", "Config changes for move between instances", "Only emails", "Only passwords", "Only images", "A", "Update Sets are the ALM vehicle."),
        _scenario("snow", "medium", "User cannot see Incident list. Check?", "GPU", "Roles/ACLs on incident table", "CSS theme only", "Mute alerts", "B", "Visibility is role/ACL driven."),
    ],
}


def fallback_bank(role_name: str) -> list[Question]:
    """Generic prep quiz when a role has no dedicated bank."""
    return [
        _mcq("career-basics", "easy", f"For a {role_name} interview, STAR answers mean:", "Sit Talk Argue Run", "Situation Task Action Result", "SQL Table Array Row", "Stop Try Again Retry", "B", "STAR structures behavioral answers."),
        _mcq("resume", "easy", "Best resume bullet style?", "Responsible for stuff", "Action + impact with measurable outcome", "Only soft skills", "Copy job description verbatim only", "B", "Impact-oriented bullets show results."),
        _mcq("communication", "medium", "When blocked on a task you should:", "Stay silent for weeks", "Raise early with options and ETA risk", "Delete the ticket", "Blame tooling only", "B", "Early escalation protects delivery."),
        _mcq("learning", "easy", "Deliberate practice means:", "Only watching videos", "Focused practice with feedback on weak skills", "Skipping fundamentals", "Avoiding projects", "B", "Practice must target gaps with feedback."),
        _scenario("workplace", "medium", "Deadline slips due to unclear requirements. Best move?", "Hide the slip", "Communicate impact and propose a revised plan", "Quit quietly", "Ship broken work without note", "B", "Transparent replanning builds trust."),
    ]


def questions_for_role(role_id: str, role_name: str) -> list[Question]:
    return list(ROLE_QUIZ_BANKS.get(role_id) or fallback_bank(role_name))
