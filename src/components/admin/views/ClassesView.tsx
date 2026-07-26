import { useMemo } from 'react'

import { BatchDetailPane } from '../batches/BatchDetailPane'
import { BatchFormPane } from '../batches/BatchFormPane'
import { BatchListPane } from '../batches/BatchListPane'
import { filterBatches } from '../batches/batchWorkspaceModel'
import { useAdminWorkspaceContext } from '../AdminWorkspaceContext'
import { defaultBatchPayload } from '../constants'

import { adminSectionRootClass } from './dashboardPolish'

/** Batches workspace (route key remains `classes` until nav rename lands). */
export function ClassesView() {
  const {
    search,
    batches,
    selectedBatchId,
    setSelectedBatchId,
    selectedBatch,
    classInsights,
    batchFormMode,
    setBatchFormMode,
    batchPayload,
    setBatchPayload,
    setEditingBatchId,
    isLoading,
    openClassDetail,
    handleCreateBatch,
    handleUpdateBatch,
    handleDeleteBatch,
    startEditBatch,
  } = useAdminWorkspaceContext()

  const visibleBatches = useMemo(() => filterBatches(batches, search), [batches, search])

  return (
    <div className={adminSectionRootClass}>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden xl:grid-cols-3 xl:grid-rows-1">
        <BatchListPane
          batches={visibleBatches}
          selectedBatchId={selectedBatchId}
          isLoading={isLoading}
          onSelect={(batchId) => {
            setSelectedBatchId(batchId)
            void openClassDetail(batchId)
          }}
          onEdit={startEditBatch}
          onDelete={handleDeleteBatch}
        />

        <BatchFormPane
          mode={batchFormMode}
          payload={batchPayload}
          isLoading={isLoading}
          onPayloadChange={setBatchPayload}
          onCreate={handleCreateBatch}
          onSave={handleUpdateBatch}
          onCancelEdit={() => {
            setBatchFormMode('create')
            setBatchPayload(defaultBatchPayload)
            setEditingBatchId(null)
          }}
        />

        <BatchDetailPane selectedBatch={selectedBatch} classInsights={classInsights} />
      </div>
    </div>
  )
}
