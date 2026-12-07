import { FolderOpen, RefreshCw } from 'lucide-react'
import TeamFiles from './TeamFiles'
import { refreshFiles, useFiles } from './files'
import { LivePill, PageHeader } from './ui'

export default function FilesPage() {
  const s = useFiles()
  return (
    <>
      <PageHeader
        icon={FolderOpen}
        title="All files"
        reason={`${s.data ? `${s.data.groups.reduce((n, g) => n + g.files.length, 0)} Excel sheets` : 'Excel sheets'} from SharePoint and OneDrive. They open with your own Microsoft sign-in.`}
        fresh={<LivePill checkedAt={s.checkedAt} error={s.error} loading={s.loading} />}
        actions={
          <button className="btn" onClick={() => refreshFiles(true)} disabled={s.loading} aria-busy={s.loading}>
            <RefreshCw size={15} aria-hidden className={s.loading ? 'spin' : ''} /> {s.loading ? 'Checking' : 'Refresh'}
          </button>
        }
      />
      <TeamFiles />
    </>
  )
}
