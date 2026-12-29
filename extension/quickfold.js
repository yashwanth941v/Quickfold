(() => {
  const all = (selector, root = document) => [...root.querySelectorAll(selector)]
  const visible = el => el?.isConnected && el.getClientRects().length && el.checkVisibility()
  const one = items => items.length === 1 ? items[0] : null
  const label = el => el.innerText.trim()
  const share = 'button[aria-label="Share"],[role="button"][aria-label="Share"]'
  const bookmark = 'button:is([data-testid="bookmark"],[data-testid="removeBookmark"],[aria-label="Bookmark"],[aria-label="Remove bookmark"])'
  const dialog = '[role="dialog"]', menu = '[role="menu"]'
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  const dark = () => Number(getComputedStyle(document.body).backgroundColor.match(/\d+/)?.[0]) < 125
  const identity = post => all('a[href*="/status/"]',post).find(a => /\/status\/\d+$/.test(a.pathname))?.pathname.split('/').pop()
  const getMark = post => one(all(bookmark,post).filter(visible))
  const state = el => {
    if (!el || el.matches(':disabled,[aria-disabled=true]')) return null
    const name = el.getAttribute('aria-label')?.toLowerCase()
    const on = el.getAttribute('aria-pressed')
    if (name === 'remove bookmark' && on !== 'false' && el.dataset.testid !== 'bookmark') return true
    if (name === 'bookmark' && on !== 'true' && el.dataset.testid !== 'removeBookmark') return false
    return null
  }

  const css = document.createElement('style')
  // Pre-arm the mask before X creates a portal. Opacity preserves layout and
  // innerText. The picker lives in the browser top layer, not the portal paint.
  css.textContent = `
    html.qf-mask #layers > div:has([role=menu],[role=dialog],[data-testid=Dropdown]),
    html.qf-mask :is([role=menu],[role=dialog],[data-testid=Dropdown]),
    html.qf-mask [data-testid=mask], .qf-muted {
      opacity:0!important; pointer-events:none!important; transition:none!important
    }
    .qf-panel {pointer-events:auto!important}
    html.qf-views button:has(+ .qf-meter){display:none!important}
    .qf-meter{display:none}
    html.qf-views button + .qf-meter{display:inline-flex;align-items:center;gap:5px;align-self:center;font:13px system-ui;font-variant-numeric:tabular-nums}
  `
  document.head.append(css)

  let views = false
  const storage = globalThis.chrome?.storage
  function setViews(value) {
    views = value === true
    document.documentElement.classList.toggle('qf-views',views)
    scan()
  }
  storage?.local.get({views:false}).then(data => setViews(data.views))
  storage?.onChanged.addListener((changes,area) => {
    if (area === 'local' && changes.views) setViews(changes.views.newValue)
  })

  function meter(post) {
    const grok = one(all('button[aria-label="Explain this post"],button[aria-label="Explain this post with Grok"]',post))
    let el = post.querySelector('.qf-meter')
    if (!views || !grok || post.querySelector('a[href$="/analytics"]')) return el?.remove()
    const row = grok.closest('[role=group]')
    const raw = row?.getAttribute('aria-label')?.match(/([\d,.]+[KMB]?)\s+views?\b/i)?.[1]
    const count = raw && /^[\d,]+$/.test(raw)
      ? new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(Number(raw.replaceAll(',',''))) : raw
    if (!el || el.previousElementSibling !== grok) {
      el?.remove()
      el = document.createElement('span')
      el.className = 'qf-meter'
      el.style.color = getComputedStyle(grok).color
      el.setAttribute('role','img')
      el.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path d="M4 21V11m5 10V3m5 18V7m5 14v-8"/></svg><span></span>'
      grok.after(el)
    }
    if (el.lastChild.textContent !== (count || '')) el.lastChild.textContent = count || ''
    const title = raw ? raw + ' views' : 'Views · Count unavailable'
    if (el.title !== title) {
      el.title = title
      el.setAttribute('aria-label',title)
    }
  }

  function scan() {
    for (const el of all('article ' + bookmark)) {
      const post = el.closest('article')
      if (!post || !identity(post)) continue
      const title = state(el) ? 'Remove bookmark' : 'Save bookmark'
      if (el.title !== title) el.title = title
      meter(post)
    }
  }
  let pending = false, toast, busy
  const muteNative = () => {
    for (const el of all('[data-testid="toast"],[role="alert"]')) {
      if (/^(Added to your Bookmarks|Added to Bookmarks|Post added to your Bookmarks|Saved to Bookmarks)\b/i.test(label(el))) el.classList.add('qf-muted')
      else el.classList.remove('qf-muted')
    }
  }
  new MutationObserver(() => {
    if (busy || toast) muteNative()
    if (!pending) requestAnimationFrame(() => { pending = false; scan() })
    pending = true
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-label','aria-pressed','data-testid']})
  scan()

  function place(el, rect) {
    const left = Math.max(6,Math.min(innerWidth-el.offsetWidth-6,rect.right-el.offsetWidth))
    const above = rect.bottom + 10 + el.offsetHeight > innerHeight && rect.top > innerHeight - rect.bottom
    const top = above ? rect.top - el.offsetHeight - 7 : rect.bottom + 7
    el.style.left = left + 'px'
    el.style.top = Math.max(6,Math.min(innerHeight-el.offsetHeight-6,top)) + 'px'
    el.style.transformOrigin = above ? 'bottom right' : 'top right'
  }
  function dismiss() { toast?.remove(); toast = null }
  function note(ctx,message,success=false) {
    dismiss()
    const el = toast = document.createElement('div')
    el.popover = 'manual'
    el.setAttribute('role','status')
    el.style.cssText = 'position:fixed;inset:auto;margin:0;box-sizing:border-box;max-width:min(310px,94vw);max-height:45vh;overflow:auto;overflow-wrap:anywhere;padding:11px 15px;border:1px solid #8884;border-radius:16px;font:500 14px/1.4 system-ui;box-shadow:0 6px 28px #0002;background:' +
      (dark() ? '#1b1d20;color:white' : 'white;color:#111820')
    el.textContent = (success ? '✓  ' : '') + message
    document.body.append(el)
    el.showPopover()
    place(el,ctx.rect)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      el.animate([{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'none'}],{duration:140,easing:'cubic-bezier(.23,1,.32,1)'})
    setTimeout(() => { if (toast === el) dismiss() },success ? 2050 : 3300)
  }
  function context(el) {
    const post = el?.closest('article')
    if (!post || el !== getMark(post)) return
    const id = identity(post), page = location.href
    if (!id) return
    const route = '/i/bookmarks/add/' + id
    return {post,id,page,route,rect:el.getBoundingClientRect(),mark:()=>getMark(post),
      valid:()=>post.isConnected && identity(post)===id && !document.hidden &&
        (location.href===page || location.pathname===route)}
  }

  // Buttons already translate Enter and Space to clicks. No gesture timers.
  // Reopen the folder list without toggling a saved post.
  window.addEventListener('keydown',e=>{
    if (e.key!=='ArrowDown' || busy || e.metaKey || e.ctrlKey || e.altKey) return
    const ctx=context(e.target.closest?.(bookmark))
    if (!ctx || state(ctx.mark())!==true) return
    e.preventDefault()
    e.stopImmediatePropagation()
    launch(ctx)
  },true)
  let forwarding
  window.addEventListener('click',e=>{
    const el=e.target.closest?.(bookmark)
    if (!el || (el===forwarding && !e.isTrusted)) return
    const ctx=context(el)
    if (!ctx) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (busy) {
      if (busy.post===ctx.post && busy.id===ctx.id && state(el)===true) busy.uncheck?.()
      return
    }
    if (!ctx.valid() || document.querySelector(dialog+','+menu)) return
    const saved=state(el)
    if (saved===null) return note(ctx,'Check bookmark status on X')
    changeBookmark(ctx,!saved)
  },true)

  async function until(ctx,read) {
    for (let i=0; i<100 && ctx.valid() && !ctx.cancelled; i++) {
      const value = read()
      if (value) return value
      await wait(32)
    }
    throw Error('Unavailable')
  }
  async function changeBookmark(ctx,save) {
    busy = ctx
    let openAfter = false
    const cancel = e => {
      if (e.type==='pointerdown' || e.type==='wheel' || e.key==='Escape') ctx.skipPicker=true
    }
    const events=['pointerdown','wheel','keydown']
    for (const event of events) window.addEventListener(event,cancel,true)
    try {
      await Promise.resolve()
      const el=ctx.mark()
      if (!ctx.valid() || location.href!==ctx.page || state(el) !== (!save) ||
          document.querySelector(dialog+','+menu)) throw Error()
      note(ctx,save?'Saving…':'Removing…')
      forwarding=el
      try { el.click() } finally { forwarding=null }
      await until(ctx,()=>state(ctx.mark())===save)
      await wait(180)
      if (!ctx.valid() || state(ctx.mark())!==save) throw Error()
      if (save && !ctx.skipPicker) openAfter=true
      else note(ctx,save?'Saved to All Bookmarks':'Bookmark removed',true)
    } catch {
      note(ctx,'Unconfirmed · Check All Bookmarks')
    } finally {
      for (const event of events) window.removeEventListener(event,cancel,true)
      busy=null
    }
    if (openAfter) launch(ctx)
  }

  function rows(box) {
    return all('button[aria-pressed],[role="button"][aria-pressed]',box)
      .filter(el=>visible(el) && label(el) && !el.matches(':disabled,[aria-disabled=true]'))
  }
  async function launch(ctx) {
    if (!ctx.valid() || document.querySelector(dialog+','+menu)) return
    busy = ctx
    let sent = false, choosing = false, owned, remove = false
    const mask = document.documentElement.classList
    const interrupt = e => {
      if (choosing || !e.isTrusted) return
      if (e.type==='keydown' && e.key!=='Escape' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // Never let a key hit the invisible native menu during loading.
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!sent && !e.isComposing && e.key.length===1) ctx.query=(ctx.query||'')+e.key
        if (!sent && e.key==='Backspace') ctx.query=ctx.query?.slice(0,-1)
        return
      }
      if (e.type==='keydown' && e.key!=='Escape') return
      ctx.cancelled = true
    }
    async function open() {
      const button = one(all(share,ctx.post).filter(visible))
      if (!button || location.href!==ctx.page || document.querySelector(dialog+','+menu)) throw Error()
      button.click()
      const item = await until(ctx,()=>one(all('[role=menuitem]').filter(el=>visible(el) && /^Bookmark to Folder$/i.test(label(el)))))
      if (!ctx.valid() || ctx.cancelled) throw Error()
      item.click()
      owned = await until(ctx,()=>one(all(dialog).filter(box=>location.pathname===ctx.route && visible(box) &&
        /Add to Folder/i.test(label(box)) && /All Bookmarks/i.test(label(box)) &&
        (rows(box).length || /Create a new Bookmark Folder/i.test(label(box))))))
      return owned
    }
    function closeOwned() {
      if (location.pathname!==ctx.route || !ctx.valid()) return
      const box = owned?.isConnected ? owned : one(all(dialog).filter(el=>/Add to Folder/i.test(label(el))))
      box?.querySelector('button[aria-label="Close"]')?.click()
    }
    mask.add('qf-mask')
    window.addEventListener('keydown',interrupt,true)
    window.addEventListener('pointerdown',interrupt,true)
    try {
      note(ctx,'Saved to All Bookmarks',true)
      const box = await open()
      dismiss()
      choosing = true
      const choice = await picker(box,ctx)
      choosing = false
      if (!choice) return
      if (!ctx.valid() || state(ctx.mark())!==true) throw Error()
      if (location.pathname!==ctx.route || one(all(dialog))!==box) throw Error()
      if (choice.remove) {
        remove=true
        return
      }
      const {name,row,pressed,checked}=choice
      if (one(rows(box).filter(el=>label(el)===name))!==row ||
          !['true','false'].includes(pressed) || row.getAttribute('aria-pressed')!==pressed) throw Error()
      sent=true
      note(ctx,'Updating folder…')
      row.click()
      await wait(380)
      if (!ctx.valid() || ctx.cancelled) throw Error()
      if (!visible(box)) await until(ctx,()=>location.href===ctx.page && !document.querySelector(dialog))
      const check = visible(box) ? box : await open()
      await until(ctx,()=>location.pathname===ctx.route && visible(check) &&
        state(ctx.mark())===true &&
        one(rows(check).filter(el=>label(el)===name))?.getAttribute('aria-pressed')===String(!checked))
      note(ctx,(checked?'Removed from ':'Saved to ')+name,true)
    } catch {
      if (!ctx.cancelled || sent) note(ctx,sent?'Unconfirmed · Check the folder on X':'Use Share → Bookmark to Folder on X')
      else dismiss()
    } finally {
      window.removeEventListener('keydown',interrupt,true)
      window.removeEventListener('pointerdown',interrupt,true)
      closeOwned()
      for (let i=0;i<15 && ctx.valid() && (owned?.isConnected || location.pathname===ctx.route);i++) await wait(20)
      mask.remove('qf-mask')
      busy = null
      if (remove && ctx.valid()) await changeBookmark(ctx,false)
      else if (ctx.valid() && location.href===ctx.page) ctx.mark()?.focus({preventScroll:true})
    }
  }
  function picker(box,ctx) {
    return new Promise(resolve=>{
      const panel = document.createElement('div')
      panel.className = 'qf-panel'
      panel.popover = 'manual'
      const shadow = panel.attachShadow({mode:'closed'})
      const night = dark()
      shadow.innerHTML = `
        <style>
          :host{color-scheme:${night?'dark':'light'};font:14px/1.35 system-ui}
          button{display:flex;align-items:center;gap:10px}
          header{padding-bottom:4px;border-bottom:1px solid #8883;font-weight:550}
          input,button{box-sizing:border-box;color:inherit;background:none;font:inherit;border:0;width:100%;padding:10px 11px;text-align:start}
          input{outline:none;min-width:0;border-bottom:1px solid #8883}
          button{border-radius:10px;cursor:pointer}
          svg{flex:none;width:17px;height:17px}
          bdi{min-width:0;overflow-wrap:anywhere;flex:1}
          button:disabled{opacity:.5;cursor:default}
          button[aria-pressed=true]{color:${night?'#72c6ff':'#0065a9'}}
          button:enabled:hover,button:focus-visible{background:#8882;outline:none}
          section{outline:none;max-height:min(288px,calc(100dvh - 128px));overflow:auto;overscroll-behavior:contain;margin:4px 0}
          small{display:block;padding:10px 11px;opacity:.7;font-size:13px}
        </style>
        <header><button type="button" aria-pressed="true" title="Remove bookmark"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 4q0-1 1-1h12q1 0 1 1v17l-7-4-7 4Z"/></svg><bdi>All Bookmarks</bdi>✓</button></header>
        <input hidden aria-label="Search folders" placeholder="Search folders…" autocomplete="off">
        <section role="group" aria-label="Folders" tabindex="-1"></section>`
      const input=shadow.querySelector('input'), list=shadow.querySelector('section')
      const allBookmarks=shadow.querySelector('header button')
      ctx.uncheck=allBookmarks.onclick=()=>finish({remove:true})
      panel.style.cssText = 'position:fixed;inset:auto;margin:0;box-sizing:border-box;max-height:calc(100dvh - 12px);padding:7px;width:min(290px,calc(100vw - 12px));border:1px solid #8884;border-radius:18px;box-shadow:0 8px 32px #0003;background:' +
        (night?'#191b1e;color:#f5f6f7':'white;color:#101419')
      const siblings = [...box.children].filter(node=>!node.inert)
      for (const node of siblings) node.inert=true
      box.append(panel)
      panel.showPopover()
      let entries=[], duplicate, saved
      function readFolders() {
        const folders = rows(box)
        const current = state(ctx.mark())
        if (entries.length===folders.length && saved===current &&
            folders.every((row,i)=>entries[i].row===row && entries[i].name===label(row) &&
              entries[i].pressed===row.getAttribute('aria-pressed'))) return
        saved=current
        const seen=new Set(['All Bookmarks'])
        duplicate=new Set()
        entries=[]
        for (const row of folders) {
          const name=label(row), pressed=row.getAttribute('aria-pressed')
          if (seen.has(name)) duplicate.add(name)
          seen.add(name)
          entries.push({row,name,pressed,checked:pressed==='true'})
        }
        draw()
        position()
      }
      const watcher = new MutationObserver(readFolders)
      watcher.observe(box,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-pressed','aria-disabled','disabled']})
      let done=false
      const position = ()=>place(panel,ctx.rect)
      const outside = e => {
        if (!e.composedPath().includes(panel)) {
          e.preventDefault()
          e.stopImmediatePropagation()
          finish()
        }
      }
      const timer = setInterval(()=>{
        if (!ctx.valid() || (box && (location.pathname!==ctx.route || !visible(box))) ||
            !visible(panel) || state(ctx.mark())!==true) finish()
      },100)
      function finish(choice) {
        if (done) return
        done=true
        delete ctx.uncheck
        watcher.disconnect()
        clearInterval(timer)
        window.removeEventListener('click',outside,true)
        window.removeEventListener('resize',position)
        panel.remove()
        for (const node of siblings) node.inert=false
        resolve(choice)
      }
      function draw() {
        const fragment = document.createDocumentFragment()
        input.hidden = entries.length<=6 && !input.value
        const query=input.value.trim().toLowerCase()
        for (const entry of entries) {
          const {name,checked,pressed}=entry
          if (!name.toLowerCase().includes(query)) continue
          const button=document.createElement('button')
          button.innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"><path d="M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Z"/></svg><bdi></bdi>'
          button.lastChild.textContent=name
          button.setAttribute('aria-pressed',String(checked))
          button.disabled=duplicate.has(name) || !['false','true'].includes(pressed)
          if (checked) button.append('✓')
          button.title=button.disabled?'Check this folder in X':(checked?'Remove from ':'Add to ')+name
          button.onclick=()=>finish(entry)
          fragment.append(button)
        }
        if (!fragment.children.length) {
          const msg=document.createElement('small')
          msg.textContent=query?'No matching folders':'No folders yet'
          fragment.append(msg)
        }
        list.replaceChildren(fragment)
      }
      input.value=ctx.query||''
      input.oninput=()=>{draw();position();input.focus({preventScroll:true})}
      shadow.addEventListener('keydown',e=>{
        e.stopPropagation()
        if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
        const buttons=all('button:enabled',list)
        const active=shadow.activeElement
        if (e.key==='Escape') finish()
        else if (e.key==='Tab') {
          if ((!e.shiftKey && active===buttons.at(-1)) || (e.shiftKey && active===allBookmarks)) finish()
          else return
        } else if (e.key==='ArrowDown' || e.key==='ArrowUp') {
          if (buttons.length) {
            const i=buttons.indexOf(active)
            const next=e.key==='ArrowDown'?i+1:(i<=0?buttons.length-1:i-1)
            buttons[next%buttons.length].focus()
          }
        } else if (e.key==='Enter' && active===input) {
          if (!e.repeat && buttons.length===1) buttons[0].click()
        } else if (active!==input && e.key.length===1 && e.key!==' ') {
          input.hidden=false
          input.focus()
          return
        } else return
        e.preventDefault()
      })
      readFolders()
      window.addEventListener('click',outside,true)
      window.addEventListener('resize',position)
      const initialFocus=input.hidden?list:input
      initialFocus.focus({preventScroll:true})
    })
  }
})()
