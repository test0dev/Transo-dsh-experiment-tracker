import { DataMaintenance } from './DataMaintenance.tsx'
import { stores } from '../data/storage.ts'
import type { Project } from './projectModel.ts'
import { LabPage, TrackerProjects } from './vendor/lab.js'
import { useState } from 'react'
import { Segments, Input, usePreviewSize } from './design/Controls.tsx'
import { modules } from './ModuleNav.tsx'
import { preferences, type Preferences } from './preferences.ts'
import s from './labWorkspace.module.css'

type Resource = 'samples' | 'equipment' | 'materials'
type Category = 'general' | 'reference' | 'fields' | 'data'
type ViewChange = (view: Preferences['view']) => void

export function LabWorkspace({
  zh,
  projects,
  settings,
  destination,
  onView,
}: {
  zh: boolean
  projects: Project[]
  destination?: import('../data/database.ts').SearchHit
  settings: boolean
  onView: ViewChange
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const initial: Resource = destination?.entity === 'equipment' ? 'equipment'
    : destination?.entity === 'material' || destination?.entity === 'batch' ? 'materials' : 'samples'
  const [resource, select] = useState<Resource>(initial)
  const [detail, setDetail] = useState(destination?.entity === 'batch' ? destination.materialId : destination?.id)
  const [category, choose] = useState<Category | 'preferences'>('preferences')
  const [actions, setActions] = useState<HTMLDivElement | null>(null)
  const sections = [
    ['preferences', t('使用偏好', 'Preferences')],
    ['general', t('操作人与预警', 'Operator & alerts')],
    ['reference', t('人员与项目', 'People & projects')],
    ['fields', t('自定义字段', 'Custom fields')],
    ['data', t('数据维护', 'Data tools')],
  ] as const
  return (
    <TrackerProjects.Provider value={projects}>
      <div className={s.workspace}>
        {settings ? (
          <div className={s.settings}>
            <nav aria-label={t('设置', 'Settings')}>
              {sections.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-current={category === id ? 'page' : undefined}
                  onClick={() => choose(id)}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className={s.body} key={category}>
              {category === 'preferences' ? (
                <PreferencesPanel zh={zh} onView={onView} />
              ) : category === 'data' ? (
                <DataMaintenance zh={zh} />
              ) : (
                <LabPage labTab="settings" labCategory={category} />
              )}
            </div>
          </div>
        ) : (
          <>
            <div className={s.bar}>
              <Segments<Resource>
                label={t('实验室资源', 'Lab resources')}
                value={resource}
                options={[
                  { value: 'samples', label: t('样本', 'Samples') },
                  { value: 'equipment', label: t('设备', 'Equipment') },
                  { value: 'materials', label: t('库存', 'Inventory') },
                ]}
                onChange={value => { setDetail(undefined); select(value) }}
              />
              <div ref={setActions} className={s.actions} />
            </div>
            <div key={resource} className={s.body}>
              <LabPage initialDetail={detail} labTab={resource} labActions={actions} />
            </div>
          </>
        )}
      </div>
    </TrackerProjects.Provider>
  )
}

function PreferencesPanel({ zh, onView }: { zh: boolean; onView: ViewChange }) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [prefs, set] = useState(preferences)
  const [failed, fail] = useState(false)
  const [minutes, edit] = useState(String(prefs.minutes))
  const designs = usePreviewSize(zh, 'designs')
  const templates = usePreviewSize(zh, 'templates')
  function update(patch: Partial<Preferences>) {
    const next = { ...prefs, ...patch }
    try {
      stores.preferences.write(next)
      set(next)
      fail(false)
      if (patch.view) onView(patch.view)
    } catch {
      fail(true)
    }
  }
  const valid = /^\d{1,4}$/.test(minutes) && Number(minutes) > 0 && Number(minutes) < 6000
  return (
    <div className={s.prefs}>
      <h2>{t('使用偏好', 'Preferences')}</h2>
      <small>{t('更改自动保存在本机。', 'Changes are saved on this device.')}</small>
      {failed && <p role="alert">{t('本机保存失败', 'Could not save locally')}</p>}
      <label>
        {t('默认首页', 'Start page')}
        <select value={prefs.home} onChange={(e) => update({ home: e.target.value as Preferences['home'] })}>
          {modules
            .filter((m) => m.id !== 'settings')
            .map((m) => (
              <option key={m.id} value={m.id}>
                {zh ? m.zh : m.en}
              </option>
            ))}
        </select>
      </label>
      <h2>{t('个人日历', 'Calendar')}</h2>
      <div>
        {t('默认视图', 'Default view')}
        <Segments<Preferences['view']>
          label={t('默认视图', 'Default view')}
          value={prefs.view}
          options={[
            { value: 'dayGridMonth', label: t('月', 'Month') },
            { value: 'timeGridWeek', label: t('周', 'Week') },
            { value: 'timeGridDay', label: t('日', 'Day') },
          ]}
          onChange={(view) => update({ view })}
        />
      </div>
      <label>
        {t('每周第一天', 'Start of week')}
        <select value={prefs.firstDay} onChange={(e) => update({ firstDay: e.target.value === '0' ? 0 : 1 })}>
          <option value="1">{t('周一', 'Monday')}</option>
          <option value="0">{t('周日', 'Sunday')}</option>
        </select>
      </label>
      <label>
        {t('显示并更新中国法定节假日', 'Show and update Chinese holidays')}
        <Input
          type="checkbox"
          checked={prefs.holidays}
          onChange={(e) => update({ holidays: e.target.checked })}
        />
      </label>
      <h2>{t('设计库', 'Design library')}</h2>
      <div>
        {t('设计预览尺寸', 'Design preview size')}
        {designs.sizePicker}
      </div>
      <h2>{t('模板库', 'Templates')}</h2>
      <div>
        {t('模板预览尺寸', 'Template preview size')}
        {templates.sizePicker}
      </div>
      <h2>{t('计时器', 'Timers')}</h2>
      <label>
        {t('默认时长（分钟）', 'Default duration (minutes)')}
        <Input
          type="number"
          min="1"
          max="5999"
          value={minutes}
          aria-invalid={!valid}
          onChange={(e) => {
            const value = e.target.value
            edit(value)
            if (/^\d{1,4}$/.test(value) && Number(value) > 0 && Number(value) < 6000)
              update({ minutes: Number(value) })
          }}
          onBlur={() => edit(String(preferences().minutes))}
        />
      </label>
      {!valid && (
        <small role="alert">{t('请输入 1 至 5999 的整数', 'Enter a whole number from 1 to 5999')}</small>
      )}
      <label>
        {t('新计时器默认开启扬声器提示', 'Enable sound for new timers')}
        <Input type="checkbox" checked={prefs.sound} onChange={(e) => update({ sound: e.target.checked })} />
      </label>
      <small>
        {t(
          '已有计时器保持原设置。Webhook 在新建时单独启用。',
          'Existing timers keep their settings. Enable webhooks individually.',
        )}
      </small>
    </div>
  )
}
