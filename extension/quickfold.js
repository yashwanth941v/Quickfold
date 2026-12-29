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
      const title = state(el) ? 'Saved · Choose a folder' : 'Bookmark · Hold or press ↓ for folders'
      if (el.title !== title) el.title = title
      meter(post)
    }
  }
  let pending = false, toast, busy, pressed, last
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

  function cancelPress() {
    clearTimeout(pressed?.timer)
    pressed = null
  }
  const target = e => e.target.closest?.(bookmark)
  window.addEventListener('pointerdown',e => {
    cancelPress()
    if (e.button || !e.isPrimary) return
    const ctx = context(target(e))
    if (!ctx) return
    const timer = setTimeout(() => {
      if (!ctx.valid()) return
      pressed.held = true
      requestPicker(ctx)
    },340)
    pressed = {ctx,timer,x:e.clientX,y:e.clientY}
  },true)
  window.addEventListener('pointermove',e => {
    if (pressed && !pressed.held && Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)>9) cancelPress()
  },true)
  for (const type of ['pointercancel','blur']) window.addEventListener(type,cancelPress)
  window.addEventListener('pointerup',()=> {
    clearTimeout(pressed?.timer)
    const current = pressed
    setTimeout(()=>{if (pressed===current) cancelPress()},500)
  },true)
  window.addEventListener('contextmenu',e=>{if (pressed?.held) e.preventDefault()},true)
  window.addEventListener('keydown', e => {
    const el = target(e)
    if (!el || !['ArrowDown','Enter',' '].includes(e.key)) return
    const ctx = context(el)
    if (!ctx) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (!e.repeat) activate(ctx,e.key==='ArrowDown'||e.shiftKey)
  },true)
  let forwarding
  window.addEventListener('click',e=>{
    if (e.target === forwarding && !e.isTrusted) return
    const held = e.isTrusted && pressed?.held, down = pressed?.ctx
    if (e.isTrusted) cancelPress()
    const el = target(e)
    if (!held && !el) return
    const ctx = context(el)
    if (!held && !ctx && !down && !el?.closest('article')) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (held || !ctx || (down && down.id!==ctx.id)) return
    activate(ctx,e.detail>1 || e.shiftKey)
  },true)

  function activate(ctx,folders) {
    if (!ctx.valid()) return
    const saved = state(ctx.mark())
    if (folders || saved || (last?.id===ctx.id && performance.now()-last.time<420)) return requestPicker(ctx)
    if (busy) return
    if (saved !== false) return note(ctx,'Check bookmark status on X')
    last = {id:ctx.id,time:performance.now()}
    saveAll(ctx)
  }
  function requestPicker(ctx) {
    if (busy?.saving && busy.id===ctx.id) { busy.choose = true; return }
    if (!busy) launch(ctx)
  }
  async function until(ctx,read) {
    for (let i=0; i<100 && ctx.valid() && !ctx.cancelled; i++) {
      const value = read()
      if (value) return value
      await wait(32)
    }
    throw Error('Unavailable')
  }
  async function saveAll(ctx) {
    busy = ctx
    ctx.saving = true
    try {
      // Finish dispatching the original activation before forwarding it.
      await Promise.resolve()
      const el = ctx.mark()
      if (!ctx.valid() || location.href!==ctx.page || state(el)!==false) throw Error()
      note(ctx,'Saving…')
      forwarding = el
      try { el.click() } finally { forwarding = null }
      await until(ctx,()=>state(ctx.mark())===true)
      await wait(220)
      if (!ctx.valid() || state(ctx.mark())!==true) throw Error()
      note(ctx,'Saved to All Bookmarks',true)
    } catch {
      note(ctx,'Unconfirmed · Check All Bookmarks')
    } finally {
      ctx.saving = false
      busy = null
      if (ctx.choose && ctx.valid()) launch(ctx)
    }
  }

  function rows(box) {
    return all('button[aria-pressed],[role="button"][aria-pressed]',box)
      .filter(el=>visible(el) && label(el) && !el.matches(':disabled,[aria-disabled=true]'))
  }
  async function launch(ctx) {
    if (!ctx.valid() || document.querySelector(dialog+','+menu)) return
    busy = ctx
    let sent = false, choosing = false, owned, saveDefault = false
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
      note(ctx,'Loading folders…')
      const box = await open()
      dismiss()
      choosing = true
      const choice = await picker(box,ctx)
      choosing = false
      if (!choice) return
      if (!ctx.valid() || location.pathname!==ctx.route || one(all(dialog))!==box) throw Error()
      if (choice.all) {
        saveDefault = state(ctx.mark())===false
        if (!saveDefault && state(ctx.mark())===true) note(ctx,'Already in All Bookmarks',true)
        else if (!saveDefault) throw Error()
        return
      }
      const {name,row} = choice
      if (one(rows(box).filter(el=>label(el)===name))!==row || row.getAttribute('aria-pressed')!=='false') throw Error()
      sent = true
      note(ctx,'Saving…')
      row.click()
      await wait(380)
      if (!ctx.valid() || ctx.cancelled) throw Error()
      if (!visible(box)) await until(ctx,()=>location.href===ctx.page && !document.querySelector(dialog))
      const check = visible(box) ? box : await open()
      await until(ctx,()=>location.pathname===ctx.route && visible(check) &&
        one(rows(check).filter(el=>label(el)===name))?.getAttribute('aria-pressed')==='true')
      note(ctx,'Saved to '+name,true)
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
      if (saveDefault && ctx.valid()) saveAll(ctx)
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
          :host{color-scheme:${night?'dark':'light'};font:15px/1.35 system-ui}
          input,button{box-sizing:border-box;color:inherit;background:none;font:inherit;border:0;width:100%;padding:10px;text-align:start}
          input{outline:none;min-width:0;border-bottom:1px solid #8883;margin-bottom:5px}
          button{display:flex;gap:10px;align-items:center;border-radius:10px;cursor:pointer}
          svg{flex:none;width:17px;height:17px}
          bdi{min-width:0;overflow-wrap:anywhere;flex:1}
          button:disabled{opacity:.6;cursor:default}
          button[aria-selected=true]{background:#1d9bf022;color:${night?'#80ceff':'#0064a6'}}
          section{max-height:min(300px,calc(100dvh - 125px));overflow:auto;overscroll-behavior:contain}
          footer,small{display:block;padding:9px 10px 5px;opacity:.68;font-size:12px}
          @media(max-height:280px){footer{display:none}}
        </style>
        <input aria-label="Search folders" placeholder="Search folders…" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="folders">
        <section role="listbox" id="folders"></section><footer>↑ ↓ Navigate　 ↵ Save　 Esc Close</footer>`
      const input = shadow.querySelector('input'), list = shadow.querySelector('section')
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
        if (entries.length===folders.length+1 && saved===current &&
            folders.every((row,i)=>entries[i+1].row===row && entries[i+1].name===label(row) &&
              entries[i+1].pressed===row.getAttribute('aria-pressed'))) return
        saved=current
        const seen=new Set(['All Bookmarks'])
        duplicate=new Set()
        entries=[{all:true,name:'All Bookmarks',checked:saved===true}]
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
      let matches=[], index=0, done=false
      const position = ()=>place(panel,ctx.rect)
      const outside = e => {
        if (!e.composedPath().includes(panel)) {
          e.preventDefault()
          e.stopImmediatePropagation()
          finish()
        }
      }
      const timer = setInterval(()=>{
        if (!ctx.valid() || location.pathname!==ctx.route || !visible(box) || !visible(panel)) finish()
      },100)
      function finish(choice) {
        if (done) return
        done=true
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
        matches=[]
        const query=input.value.trim().toLowerCase()
        for (const entry of entries) {
          const {name,checked,row,all} = entry
          if (!name.toLowerCase().includes(query)) continue
          const button=document.createElement('button')
          button.innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"><path d="'+
            (all?'M6 3h12v18l-6-4-6 4Z':'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Z')+'"/></svg><bdi></bdi>'
          button.lastChild.textContent=name
          button.setAttribute('role','option')
          button.tabIndex=-1
          button.disabled = all ? saved===null : (duplicate.has(name) || row.getAttribute('aria-pressed')!=='false')
          if (checked) {
            button.append('✓')
            button.setAttribute('aria-label',name+', saved')
          } else if (button.disabled) {
            button.append('—')
            button.title='Check this folder in X'
          }
          if (!button.disabled) {
            const i = matches.length
            button.id='choice-'+i
            matches.push(button)
            button.onclick=()=>finish(entry)
            button.onpointermove=()=>{ if(index!==i) select(i,false) }
          }
          fragment.append(button)
        }
        if (!fragment.children.length) {
          const msg=document.createElement('small')
          msg.textContent='No matching folders'
          fragment.append(msg)
        }
        list.replaceChildren(fragment)
        list.scrollTop=0
        index=0
        select(0)
      }
      function select(next,scroll=true) {
        matches[index]?.setAttribute('aria-selected','false')
        index=next
        const el=matches[index]
        if (!el) return input.removeAttribute('aria-activedescendant')
        el.setAttribute('aria-selected','true')
        input.setAttribute('aria-activedescendant',el.id)
        if (scroll) el.scrollIntoView({block:'nearest'})
      }
      input.value=ctx.query||''
      input.oninput=()=>{draw();position()}
      list.onmousedown=e=>e.preventDefault()
      input.onkeydown=e=>{
        e.stopPropagation()
        if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
        if (e.key==='Escape' || e.key==='Tab') finish()
        else if (e.key==='Enter') { if (!e.repeat) matches[index]?.click() }
        else if (e.key==='ArrowDown' || e.key==='ArrowUp') {
          if (matches.length) select((index+matches.length+(e.key==='ArrowDown'?1:-1))%matches.length)
        } else return
        e.preventDefault()
      }
      readFolders()
      window.addEventListener('click',outside,true)
      window.addEventListener('resize',position)
      input.focus({preventScroll:true})
    })
  }
})()
