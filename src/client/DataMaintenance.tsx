import { useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { DoctorReport } from '../data/lab.ts'
import { labCommand } from './labReferences.ts'
import s from './labWorkspace.module.css'

const names: Record<string, string> = {
  projects: '项目',
  experiments: '实验',
  logs: '实验日志',
  images: '日志图片',
  designs: '设计',
  markers: '标准品模板',
  protocols: '个人方案模板',
  favorites: '收藏',
  care: '饲养与培养',
  racks: '架位图',
  appointments: '日程',
  todos: '待办',
  timers: '计时器',
  samples: '样本',
  materials: '物料',
  batches: '批次',
  'stock-tx': '库存流水',
  approvals: '审批',
  equipment: '设备',
  reservations: '预约',
  'storage-nodes': '存储位置',
  maintenance: '维护',
  usage: '使用记录',
  events: '台账事件',
  config: '配置',
}

export function DataMaintenance({ zh }: { zh: boolean }) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const [report, setReport] = useState<DoctorReport>()
  async function run(action: 'check' | 'fix' | 'export') {
    if (busy) return
    setBusy(true)
    warn('')
    try {
      if (action === 'export') {
        const data = await labCommand('export')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
        a.download = 'experiment-tracker-' + new Date().toISOString().slice(0, 10) + '.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10000)
      } else {
        setReport(undefined)
        setReport(await labCommand<DoctorReport>('doctor', { fix: action === 'fix' }))
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={s.prefs}>
      <h2>{t('数据维护', 'Data maintenance')}</h2>
      <small>
        {t(
          '检查本机 SQLite 数据库、实验记录、计划、模板、日志图片和实验室台账。',
          'Check SQLite, experiments, plans, templates, log images and lab records.',
        )}
      </small>
      <div>
        {t('只读检查数据和关联关系', 'Check records and references without modifying them')}
        <Button disabled={busy} onClick={() => run('check')}>
          {t('检查', 'Check')}
        </Button>
      </div>
      <div>
        {t(
          '根据流水修正批次余额，重建方案编号索引。保留无法确认的记录。',
          'Recalculate batch balances and rebuild the protocol code index. Keep unresolved records.',
        )}
        <Button disabled={busy} onClick={() => run('fix')}>
          {t('检查并修复', 'Check and repair')}
        </Button>
      </div>
      <div>
        {t(
          '导出本机业务记录和台账，包含人员及路径，不含通知地址和外部文件。',
          'Export local records, names and paths. Excludes webhooks and external files.',
        )}
        <Button disabled={busy} onClick={() => run('export')}>
          {t('导出 JSON', 'Export JSON')}
        </Button>
      </div>
      {busy && <p role="status">{t('处理中…', 'Working…')}</p>}
      {error && <p role="alert">{error}</p>}
      {report && (
        <>
          <h2 role="status">
            {report.issues.length
              ? t('检查结果', 'Results') + ' · ' + report.issues.length
              : t('检查完成，未发现问题', 'No issues found')}
          </h2>
          {report.issues.map((i, n) => (
            <p key={n}>
              {i.fixed
                ? t('已修复', 'Fixed')
                : i.severity === 'warn'
                  ? t('提醒', 'Warning')
                  : t('需处理', 'Error')}{' '}
              · {i.check} · {i.id} · {i.message}
            </p>
          ))}
          <small>
            {Object.entries(report.counts)
              .map(([k, n]) => (zh ? (names[k] ?? k) : k) + ' ' + n)
              .join(' · ')}
          </small>
        </>
      )}
    </section>
  )
}
