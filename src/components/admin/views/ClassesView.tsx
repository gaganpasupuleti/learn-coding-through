import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { useAdminWorkspaceContext } from '../AdminWorkspaceContext'
import { BatchCatalogImportPanel } from '../batches/BatchCatalogImportPanel'
import { BatchDetailPane } from '../batches/BatchDetailPane'
import { BatchFormPane } from '../batches/BatchFormPane'
import { BatchListPane } from '../batches/BatchListPane'
import { filterBatches, formatBatchCode } from '../batches/batchWorkspaceModel'
import { defaultBatchPayload } from '../constants'

import { adminPageEyebrowClass, adminPageTitleClass, adminSectionRootClass, adminToolbarClass } from './dashboardPolish'

type BatchesTab = 'catalog' | 'import'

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
    loadAdminData,
  } = useAdminWorkspaceContext()

  const [tab, setTab] = useState<BatchesTab>('catalog')
  const visibleBatches = useMemo(() => filterBatches(batches, search), [batches, search])

  return (
    <div className={adminSectionRootClass} data-testid="batches-workspace">
      <div className={adminToolbarClass}>
        <div className="min-w-0">
          <p className={adminPageEyebrowClass}>Learning ops</p>
          <h2 className={adminPageTitleClass}>Batches</h2>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1 rounded-md border border-border/70 p-0.5">
          <Button
            type="button"
            size="sm"
            variant={tab === 'catalog' ? 'secondary' : 'ghost'}
            className="h-7 text-xs"
            onClick={() => setTab('catalog')}
          >
            Catalog
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === 'import' ? 'secondary' : 'ghost'}
            className="h-7 text-xs"
            onClick={() => setTab('import')}
          >
            Import
          </Button>
        </div>
      </div>

      {tab === 'import' ? (
        <BatchCatalogImportPanel onCommitted={() => void loadAdminData()} />
      ) : (
        <div className={cn('grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden xl:grid-cols-3 xl:grid-rows-1')}>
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
            editingBatchCode={
              selectedBatch ? formatBatchCode(selectedBatch) : null
            }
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
      )}
    </div>
  )
}
