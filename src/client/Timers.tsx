import { preferences } from './preferences.ts'
import { useState, useEffect, useSyncExternalStore } from 'react'
import type { Experiment, Project } from './projectModel.ts'
import { Button, Dialog, Input } from './design/Controls.tsx'
import { localOwner } from './members.ts'
import { clockText, remaining, validEndpoint, type Timer } from './timerModel.ts'
import * as service from './timerService.ts'
import { durationHint, timerOnDay, type Todo } from './todayModel.ts'
import page from './page.module.css'
import s from './timers.module.css'

export function useTimers() {
  const items = useSyncExternalStore(service.subscribe, service.snapshot)
  const failed = useSyncExternalStore(service.subscribe, service.unavailable)
  useEffect(() => {
    service.startTimers()
  }, [])
  return { items: items.filter((t) => t.ownerId === localOwner.id), failed }
}

export function TimerForm({
  todo,
  zh,
  experiments,
  projects,
  initial,
  close,
}: {
  zh: boolean
  experiments: Experiment[]
  projects: Project[]
  initial?: string
  todo?: Todo
  close: () => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [name, setName] = useState(todo?.title ?? '')
  const [parts, setParts] = useState(() =>
    clockText(durationHint(todo?.title ?? '') || preferences().minutes * 60000)
      .split(':')
      .map((n) => String(Number(n))),
  )
  const [linked, link] = useState(initial ?? '')
  const [sound, setSound] = useState(() => preferences().sound)
  const [hook, setHook] = useState(false)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const duration = parts.reduce((n, v) => n * 60 + Number(v), 0) * 1000
  const valid = parts.every((v, i) => /^\d{1,2}$/.test(v) && Number(v) < (i === 0 ? 100 : 60)) && duration > 0
  const selected = experiments.find((e) => e.id === linked)
  async function submit() {
    if (busy || !valid || (hook && !validEndpoint(url.trim()))) return
    setBusy(true)
    const ok = await service.addTimer({
      name: name.trim() || selected?.name || t('倒计时', 'Countdown'),
      experimentId: linked || undefined,
      todoId: todo?.id,
      duration,
      sound,
      webhook: hook ? url.trim() : undefined,
    })
    if (ok) close()
    else {
      warn(t('计时器无法保存，请检查本机存储。', 'Unable to save locally.'))
      setBusy(false)
    }
  }
  return (
    <Dialog title={t('新建计时器', 'New timer')} zh={zh} close={close}>
      <label>
        {t('名称', 'Name')}
        <Input
          autoFocus
          maxLength={80}
          placeholder={selected?.name || t('倒计时', 'Countdown')}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className={s.fields}>
        {[t('小时', 'Hours'), t('分钟', 'Minutes'), t('秒', 'Seconds')].map((label, i) => (
          <label key={i}>
            {label}
            <Input
              type="number"
              min={0}
              max={i === 0 ? 99 : 59}
              value={parts[i]}
              onChange={(e) => setParts(parts.map((v, j) => (i === j ? e.target.value : v)))}
            />
          </label>
        ))}
      </div>
      {!valid && (
        <small role="alert">
          {t('请设置 1 秒至 99 小时 59 分 59 秒，分和秒均小于 60。', 'Enter 00:00:01 to 99:59:59.')}
        </small>
      )}
      <label>
        {t('关联实验', 'Experiment')}
        <select value={linked} onChange={(e) => link(e.target.value)}>
          <option value="">{t('不关联', 'None')}</option>
          {projects.map((p) => (
            <optgroup key={p.id} label={p.name}>
              {experiments
                .filter((e) => e.project === p.id)
                .map((e) => (
                  <option value={e.id} key={e.id}>
                    {e.code??e.id} · {e.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className={page.picks}>
        <div className={s.row}>
          <label>
            <Input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
            {t('扬声器提示', 'Sound')}
          </label>
          {sound && (
            <Button
              size="sm"
              onClick={async () => {
                warn(
                  (await service.enableSound()) && service.chime()
                    ? ''
                    : t('当前无法播放声音', 'Audio unavailable'),
                )
              }}
            >
              {t('试听', 'Preview')}
            </Button>
          )}
        </div>
        <label>
          <Input type="checkbox" checked={hook} onChange={(e) => setHook(e.target.checked)} />
          Webhook
        </label>
      </div>
      {hook && (
        <label>
          {t('Webhook 地址', 'Webhook URL')}
          <Input
            type="password"
            autoComplete="off"
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <small>
            {t(
              '地址明文保存在本机，删除计时器后移除。到期向该地址 POST 计时器名称、编号、时长、到期时间和实验编号。需允许跨域 JSON 请求。',
              'URL stored locally in plain text until deletion. Sends timer name, IDs, duration, expiry and experiment ID via POST. Requires CORS for JSON.',
            )}
          </small>
          {!validEndpoint(url.trim()) && (
            <small role="alert">
              {t('请输入 HTTPS 地址，本机回环地址也可使用 HTTP。', 'Enter HTTPS or local loopback HTTP.')}
            </small>
          )}
        </label>
      )}
      {error && <small role="alert">{error}</small>}
      <div className={s.row}>
        <Button onClick={close}>{t('取消', 'Cancel')}</Button>
        <Button
          variant="primary"
          disabled={busy || !valid || (hook && !validEndpoint(url.trim()))}
          onClick={submit}
        >
          {t('开始计时', 'Start timer')}
        </Button>
      </div>
    </Dialog>
  )
}

function TimerCard({ timer: a, zh, experiment }: { timer: Timer; zh: boolean; experiment?: Experiment }) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [now, tick] = useState(Date.now)
  const [confirm, ask] = useState(false)
  const running = a.state === 'running',
    done = a.state === 'finished'
  useEffect(() => {
    tick(Date.now())
    if (!running && a.delivery !== 'sending') return
    const handle = window.setInterval(() => tick(Date.now()), 500)
    return () => window.clearInterval(handle)
  }, [running, a.deadline, a.delivery])
  const ms = remaining(a, now)
  const delivery = a.delivery === 'sending' && now - (a.attemptAt ?? 0) >= 15000 ? 'failed' : a.delivery
  const state = {
    running: t('计时中', 'Running'),
    ready: t('待开始', 'Ready'),
    paused: t('已暂停', 'Paused'),
    finished: t('已到时', 'Finished'),
  }[a.state]
  return (
    <article className={s.card} data-state={a.state}>
      <div className={s.row}>
        <strong>{a.name}</strong>
        <span className={s.state}>{state}</span>
      </div>
      <small>
        {experiment
          ? (experiment.code??experiment.id) + ' · ' + experiment.name
          : a.experimentId || t('独立计时器', 'Standalone')}
      </small>
      <div className={s.clock}>{clockText(ms)}</div>
      <progress value={a.duration - ms} max={a.duration} aria-label={a.name} />
      <div className={s.row}>
        <small>
          {t('总时长', 'Duration')} {clockText(a.duration)}
        </small>
        <small>
          {a.sound ? t('扬声器', 'Sound') : t('静音', 'Silent')}
          {a.webhook ? ' · Webhook' : ''}
        </small>
      </div>
      {a.soundFailed && <small role="alert">{t('未能播放提示音', 'Sound unavailable')}</small>}
      {delivery && (
        <div className={s.row}>
          <small>
            Webhook ·{' '}
            {
              {
                sent: t('已送达', 'Delivered'),
                failed: t('未确认送达', 'Unconfirmed'),
                sending: t('等待确认', 'Pending'),
              }[delivery]
            }
          </small>
          {delivery === 'failed' && (
            <Button size="sm" onClick={() => service.retry(a)}>
              {t('重新发送', 'Resend')}
            </Button>
          )}
        </div>
      )}
      <div className={s.actions}>
        {confirm ? (
          <>
            <Button size="sm" onClick={() => ask(false)}>
              {t('取消', 'Cancel')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => service.control(a, 'delete')}>
              {t('确认删除', 'Confirm deletion')}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              className={s.control}
              variant="outline"
              onClick={() => service.control(a, running ? 'pause' : 'start')}
            >
              {running
                ? t('暂停', 'Pause')
                : done
                  ? t('再次开始', 'Restart')
                  : a.state === 'paused'
                    ? t('继续', 'Resume')
                    : t('开始', 'Start')}
            </Button>
            <Button size="sm" disabled={a.state === 'ready'} onClick={() => service.control(a, 'reset')}>
              {t('重置', 'Reset')}
            </Button>
            <Button size="sm" onClick={() => ask(true)}>
              {t('删除', 'Delete')}
            </Button>
          </>
        )}
      </div>
    </article>
  )
}

type Props = { selected?: string; zh: boolean; experiments: Experiment[]; projects: Project[]; initial?: string }
export function Timers({ zh, experiments, projects, initial, selected }: Props) {
  const { items, failed } = useTimers()
  const [creating, create] = useState(false)
  const list = items.filter((t) => !initial || t.experimentId === initial)
  if (selected) list.sort((a,b) => Number(b.id === selected) - Number(a.id === selected))
  const running = list.filter((t) => t.state === 'running').length
  const t = (cn: string, en: string) => (zh ? cn : en)
  return (
    <section className={initial ? s.linked : undefined}>
      <div className={s.row}>
        <div>
          {initial ? (
            <strong>{t('实验计时器', 'Experiment timers')}</strong>
          ) : (
            <h1>{t('计时器', 'Timers')}</h1>
          )}
          {(!initial || list.length > 0) && (
            <small>
              {t(`${running} 个计时中 · 共 ${list.length} 个`, `${running} running · ${list.length} total`)}
            </small>
          )}
        </div>
        <Button
          size={initial ? 'sm' : undefined}
          variant={initial ? 'outline' : 'primary'}
          disabled={failed}
          onClick={() => create(true)}
        >
          {t('＋ 新建计时器', '＋ New timer')}
        </Button>
      </div>
      {failed && (
        <p role="alert">{t('本机存储异常，计时通知不可用。', 'Storage unavailable. Timer alerts paused.')}</p>
      )}
      {!list.length && !initial && (
        <div className={s.empty}>
          <strong>{t('还没有计时器', 'No timers yet')}</strong>
          <small>
            {t(
              '可同时运行多个倒计时，分别关联实验、设置声音或 Webhook。',
              'Run multiple timers with optional experiments, audio and webhooks.',
            )}
          </small>
        </div>
      )}
      {!!list.length && (
        <div className={s.list}>
          {list.map((a) => (
            <TimerCard
              key={a.id}
              timer={a}
              zh={zh}
              experiment={experiments.find((e) => e.id === a.experimentId)}
            />
          ))}
        </div>
      )}
      {!initial && (
        <small>
          {t(
            '请保持应用运行。休眠或退出期间到期的计时器会在恢复后补提醒。',
            'Keep the app running. Missed alerts are processed on return.',
          )}
        </small>
      )}
      {creating && (
        <TimerForm
          zh={zh}
          experiments={experiments}
          projects={projects}
          initial={initial}
          close={() => create(false)}
        />
      )}
    </section>
  )
}

export function TimerAlerts({ zh }: { zh: boolean }) {
  const { items } = useTimers()
  const due = items.filter((a) => a.state === 'finished' && !a.acknowledged)
  if (!due.length) return null
  return (
    <aside className={s.alerts} role="status">
      {due.map((a) => (
        <div key={a.id} className={s.row}>
          <span>
            {zh ? '计时结束' : 'Time’s up'} · {a.name}
          </span>
          <Button size="sm" onClick={() => service.control(a, 'ack')}>
            {zh ? '知道了' : 'Dismiss'}
          </Button>
        </div>
      ))}
    </aside>
  )
}

export function TimerLine({
  timer,
  zh,
  compact = false,
  readOnly = false,
}: {
  timer: Timer
  zh: boolean
  compact?: boolean
  readOnly?: boolean
}) {
  const [now, tick] = useState(Date.now)
  const running = timer.state === 'running'
  useEffect(() => {
    tick(Date.now())
    if (!running) return
    const handle = window.setInterval(() => tick(Date.now()), 500)
    return () => window.clearInterval(handle)
  }, [running, timer.deadline])
  const label = running
    ? zh
      ? '暂停'
      : 'Pause'
    : timer.state === 'paused'
      ? zh
        ? '继续'
        : 'Resume'
      : timer.state === 'finished'
        ? zh
          ? '再次开始'
          : 'Restart'
        : zh
          ? '开始'
          : 'Start'
  return (
    <div className={s.line} data-state={timer.state}>
      {!compact && <span title={timer.name}>{timer.name}</span>}
      {readOnly && timer.state === 'paused' && <b>{zh ? '已暂停' : 'Paused'}</b>}
      <b>{timer.state === 'finished' ? (zh ? '已到时' : 'Finished') : clockText(remaining(timer, now))}</b>
      {!readOnly && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => service.control(timer, running ? 'pause' : 'start')}
        >
          {label}
        </Button>
      )}
    </div>
  )
}

export function DayTimers({
  zh,
  projects,
  experiments,
  day,
  items,
  failed,
}: {
  zh: boolean
  projects: Project[]
  experiments: Experiment[]
  day: string
  items: Timer[]
  failed: boolean
}) {
  const [creating, create] = useState(false)
  const list = items.filter((a) => (a.state === 'paused' || a.state === 'ready') && timerOnDay(a, day))
  return (
    <div className={s.strip}>
      <div className={s.track}>
        {list.map((a) => (
          <TimerLine key={a.id} timer={a} zh={zh} />
        ))}
      </div>
      <Button size="sm" variant="outline" disabled={failed} onClick={() => create(true)}>
        {zh ? '＋ 新建计时器' : '＋ New timer'}
      </Button>
      {creating && (
        <TimerForm zh={zh} projects={projects} experiments={experiments} close={() => create(false)} />
      )}
    </div>
  )
}
