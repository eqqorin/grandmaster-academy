import { GuestSession } from './guestSession.ts'
import type { Member } from './guestSession.ts'
import { resultText, replay } from './rules.ts'
export async function attach(member: Member, target: HTMLElement | null) {
  const manager = new GuestSession()
  const active = () =>
    (window as Window & { academyLocalProfile?: string }).academyLocalProfile === member.account
  if (!active()) return
  const area = document.createElement('div'),
    status = document.createElement('p')
  area.id = 'quickMember'
  status.role = 'status'
  document.getElementById(area.id)?.remove()
  target?.after(area)
  area.append(status)
  const button = (label: string, fn: () => Promise<void>) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    b.style.minHeight = '44px'
    b.onclick = async () => {
      if (!active()) return
      b.disabled = true
      try {
        await fn()
      } catch {
        status.textContent = 'Could not load Quick Play. Try again.'
      } finally {
        b.disabled = false
      }
    }
    area.append(b)
    return b
  }
  async function claim() {
    if (!active()) return
    try {
      if (await manager.merge(member)) {
        status.textContent = 'Your guest games, medals and casual ratings are saved.'
        retry.remove()
      }
    } catch {
      status.textContent = 'Guest progress is still pending. Retry on this device.'
      retry.hidden = false
    }
  }
  const retry = button('Retry saving guest progress', claim)
  retry.hidden = true
  if (manager.canMerge(member)) await claim()
  else if ((manager.cached()?.total || manager.cached()?.medals.length) && active()) {
    const save = button('Save guest progress from this browser', async () => {
      if (!manager.prepareSignup()) {
        status.textContent = 'This session cannot be transferred. Check your browser storage.'
        return
      }
      // Existing members explicitly chose to import this browser's guest session.
      member = { ...member, explicitImport: true }
      save.remove()
      await claim()
    })
  }
  const out = document.createElement('div')
  let offset = 0
  const more = button('View Quick Play history', async () => {
    const data = await manager.library(member, offset)
    if (!active()) return
    if (!offset) {
      out.replaceChildren()
      const text = document.createElement('p')
      text.textContent = data.sessions.length
        ? 'Medals: ' + (data.medals.join(', ') || 'None yet')
        : 'No guest games saved.'
      out.append(text)
      for (const s of data.sessions) {
        const p = document.createElement('p')
        p.textContent =
          'Casual ratings · ' +
          Object.entries(s.ratings)
            .map(([k, v]) => k + ' ' + v)
            .join(' · ')
        out.append(p)
      }
    }
    for (const m of data.history) {
      const detail = document.createElement('details'),
        label = document.createElement('summary'),
        p = document.createElement('p')
      label.textContent = [
        new Date(m.ended).toLocaleDateString(),
        m.clock,
        resultText(m.result, m.side),
        m.reason,
      ].join(' · ')
      p.textContent = replay(m.moves).history().join(' ') || 'No moves'
      detail.append(label, p)
      out.append(detail)
    }
    offset += data.history.length
    more.hidden = data.history.length < 30
    more.textContent = 'More games'
  })
  area.append(out)
}
