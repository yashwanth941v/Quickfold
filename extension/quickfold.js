(() => {
  const all = (selector, root = document) => [...root.querySelectorAll(selector)]
  const visible = el => el?.isConnected && el.getClientRects().length && el.checkVisibility()
  const one = items => items.length === 1 ? items[0] : null
  const label = el => el.innerText.trim()
  const share = 'button[aria-label="Share"],[role="button"][aria-label="Share"]'
  const dialog = '[role="dialog"]'
  const menu = '[role="menu"]'
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  let busy = false

  function note(message) {
    const el = document.createElement('div')
    el.popover = 'manual'
    el.setAttribute('role','status')
    el.style.cssText = 'position:fixed;inset:auto 12px 56px;margin:auto;width:fit-content;padding:12px 18px;background:#202327;color:white;border:1px solid #ffffff30;border-radius:22px;font:500 15px system-ui;box-shadow:0 5px 24px #0003'
    el.textContent = message
    document.body.append(el)
    el.showPopover()
    setTimeout(() => el.remove(), 3600)
  }

  function identity(post) {
    return all('a[href*="/status/"]', post).find(a => /\/status\/\d+$/.test(a.pathname))?.href
  }

  function rows(box) {
    return all('button[aria-pressed],[role="button"][aria-pressed]', box)
      .filter(el => visible(el) && label(el) && !el.matches(':disabled,[aria-disabled=true]'))
  }

  async function launch(trigger, post) {
    if (busy || document.querySelector(dialog + ',' + menu)) return
    const id = identity(post), page = location.href
    const route = '/i/bookmarks/add/' + id?.split('/').pop()
    const valid = () => id && visible(trigger) && identity(post) === id && (location.href === page || location.pathname === route) && !document.hidden
    if (!valid()) return
    busy = true
    const originalColor = trigger.style.color
    trigger.style.color = '#1d9bf0'
    let sent = false, interrupted = false
    const interrupt = e => { if (e.isTrusted) interrupted = true }
    async function until(read) {
      for (let i = 0; i < 90 && valid() && !interrupted; i++) {
        const value = read()
        if (value) return value
        await wait(35)
      }
      throw Error('Unavailable')
    }
    async function open() {
      const button = one(all(share,post).filter(visible))
      if (!button || document.querySelector(dialog + ',' + menu)) throw Error()
      button.click()
      const item = await until(() => one(all('[role="menuitem"]').filter(el =>
        visible(el) && /^Bookmark to Folder$/i.test(label(el)))))
      if (!valid() || interrupted) throw Error()
      item.click()
      return until(() => one(all(dialog).filter(box => location.pathname === route && visible(box) &&
        /Add to Folder/i.test(label(box)) && /All Bookmarks/i.test(label(box)) && rows(box).length)))
    }
    for (const type of ['pointerdown','keydown']) window.addEventListener(type,interrupt,true)
    try {
      const box = await open()
      const choice = await picker(box, trigger, valid)
      if (!choice) return
      interrupted = false
      const {name, row} = choice
      if (!valid() || location.pathname !== route || one(rows(box).filter(el => label(el) === name)) !== row ||
          row.getAttribute('aria-pressed') !== 'false' || one(all(dialog)) !== box) throw Error()
      sent = true
      row.click()
      await wait(450)
      if (interrupted || !valid()) throw Error()
      // Read back membership. A dismissed dialog alone proves nothing.
      const check = visible(box) ? box : await open()
      if (location.pathname !== route) throw Error()
      await until(() => location.pathname === route && visible(check) && one(rows(check).filter(el => label(el) === name))?.getAttribute('aria-pressed') === 'true')
      if (!interrupted && valid()) {
        check.querySelector('button[aria-label="Close"]')?.click()
        note('✓  Saved to ' + name)
      }
    } catch {
      note(sent ? 'Unconfirmed · Check the folder on X' : 'Use Share → Bookmark to Folder on X')
    } finally {
      busy = false
      trigger.style.color = originalColor
      for (const type of ['pointerdown','keydown']) window.removeEventListener(type,interrupt,true)
    }
  }

  function picker(box, trigger, valid) {
    return new Promise(resolve => {
      const panel = document.createElement('div')
      panel.popover = 'manual'
      const shadow = panel.attachShadow({mode:'closed'})
      const dark = Number(getComputedStyle(document.body).backgroundColor.match(/\d+/)?.[0]) < 125
      shadow.innerHTML = `
        <style>
          :host{color-scheme:${dark?'dark':'light'};font:15px system-ui}
          input,button{box-sizing:border-box;color:inherit;background:none;font:inherit;border:0;width:100%;padding:11px;text-align:left}
          input{outline:none;border-bottom:1px solid #8883;margin-bottom:5px}
          button{display:flex;gap:12px;align-items:center;border-radius:10px;cursor:pointer;overflow-wrap:anywhere}
          button:before{content:"";width:15px;height:11px;border:1.5px solid;border-radius:3px;flex:none;opacity:.65}
          button:disabled{opacity:.55;cursor:default}
          button:disabled:after{content:"✓";margin-left:auto}
          button[aria-selected=true],button:enabled:hover{background:#1d9bf022;color:${dark?'#77c7ff':'#0064a6'}}
          section{max-height:min(280px,50vh);overflow:auto}
          footer{padding:9px 11px 5px;opacity:.65;font-size:12px}
        </style>
        <input aria-label="Search folders" placeholder="Search folders…" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="folders">
        <section role="listbox" id="folders"></section><footer>↑ ↓ Navigate　 ↵ Save　 Esc Close</footer>`
      const input = shadow.querySelector('input'), list = shadow.querySelector('section')
      const rect = trigger.getBoundingClientRect()
      panel.style.cssText = 'position:fixed;inset:auto;margin:0;padding:7px;width:min(286px,85vw);border:1px solid #8884;border-radius:18px;box-shadow:0 12px 48px #0004;background:' +
        (dark ? '#191b1e;color:#f5f6f7' : 'white;color:#101419')
      box.append(panel)
      panel.showPopover()
      // The popover is in the browser top layer, outside ancestor painting.
      const paint = document.createElement('style')
      paint.textContent = '[role="dialog"]:has(> .quickfold-panel),div:has(> [role="dialog"] > .quickfold-panel){background:transparent!important;box-shadow:none!important;border-color:transparent!important}'
      panel.className = 'quickfold-panel'
      document.head.append(paint)
      const outside = e => {
        if (!e.composedPath().includes(panel)) {
          e.preventDefault()
          e.stopPropagation()
          close()
        }
      }
      window.addEventListener('click', outside, true)
      const beneath = [...box.children].filter(el => el !== panel)
      const restore = beneath.map(el => [el, el.style.opacity, el.inert])
      for (const el of beneath) { el.style.opacity = '0'; el.inert = true }
      let index = 0, matches = []
      function finish(choice) {
        clearInterval(timer)
        window.removeEventListener('click', outside, true)
        paint.remove()
        panel.remove()
        for (const [el,opacity,inert] of restore) { el.style.opacity = opacity; el.inert = inert }
        resolve(choice)
      }
      function close() {
        finish()
        box.querySelector('button[aria-label="Close"]')?.click()
        trigger.focus({preventScroll:true})
      }
      const timer = setInterval(() => {
        if (!valid() || !visible(box) || !visible(panel)) finish()
      },100)
      function draw() {
        list.replaceChildren()
        matches = []
        for (const row of rows(box)) {
          const name = label(row)
          if (!name.toLowerCase().includes(input.value.trim().toLowerCase())) continue
          const button = document.createElement('button')
          button.textContent = name
          button.setAttribute('role','option')
          button.disabled = row.getAttribute('aria-pressed') !== 'false'
          button.tabIndex = -1
          if (!button.disabled) {
            button.id = 'choice-' + matches.length
            matches.push(button)
            button.onclick = () => finish({row,name})
          }
          list.append(button)
        }
        if (!list.children.length) list.textContent = 'No matching folders'
        index = 0
        highlight()
      }
      function highlight() {
        matches.forEach((el,i) => el.setAttribute('aria-selected', String(index === i)))
        input.setAttribute('aria-activedescendant', matches[index]?.id || '')
        matches[index]?.scrollIntoView({block:'nearest'})
      }
      input.oninput = draw
      input.onkeydown = e => {
        e.stopPropagation()
        if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
        if (e.key === 'Escape') close()
        else if (e.key === 'Enter') { if (!e.repeat) matches[index]?.click() }
        else if (e.key === 'Tab') close()
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (matches.length) index = (index + matches.length + (e.key === 'ArrowDown' ? 1 : -1)) % matches.length
          highlight()
        } else return
        e.preventDefault()
      }
      draw()
      panel.style.left = Math.max(6,Math.min(innerWidth-panel.offsetWidth-6,rect.right-panel.offsetWidth))+'px'
      panel.style.top = Math.max(6,rect.bottom+panel.offsetHeight+10 < innerHeight ? rect.bottom+6 : rect.top-panel.offsetHeight-6)+'px'
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        panel.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:110})
      input.focus({preventScroll:true})
    })
  }

  function scan() {
    for (const button of all(share)) {
      const post = button.closest('article')
      if (!post || post.querySelector('.quickfold-open') || !identity(post)) continue
      const trigger = document.createElement('button')
      trigger.className = 'quickfold-open'
      trigger.title = 'Save to folder'
      trigger.setAttribute('aria-label', trigger.title)
      trigger.style.cssText = 'display:grid;place-items:center;width:32px;height:32px;flex:none;align-self:center;border:0;border-radius:50%;background:none;cursor:pointer;padding:0;color:'+getComputedStyle(button).color
      trigger.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Z"/><path d="M9 13h6m-3-3v6"/></svg>'
      trigger.onmouseenter = () => trigger.style.background = '#1d9bf021'
      trigger.onmouseleave = () => trigger.style.background = 'none'
      trigger.onclick = e => {e.stopPropagation(); e.preventDefault(); launch(trigger,post)}
      button.after(trigger)
    }
  }
  let pending = false
  new MutationObserver(() => {
    if (!pending) requestAnimationFrame(() => { pending = false; scan() })
    pending = true
  }).observe(document.body,{childList:true,subtree:true})
  scan()
})()
