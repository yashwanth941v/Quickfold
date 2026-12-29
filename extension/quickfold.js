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
    html.qf-mask [data-testid=mask] {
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
      const title = state(el) ? 'Edit bookmark folders' : 'Save bookmark'
      if (el.title !== title) el.title = title
      meter(post)
    }
  }
  let pending = false, toast, busy
  new MutationObserver(() => {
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
  function note(message) {
    dismiss()
    const el = toast = document.createElement('div')
    el.popover = 'manual'
    el.setAttribute('role','status')
    el.style.cssText = 'position:fixed;inset:auto;margin:0;box-sizing:border-box;max-width:min(310px,94vw);max-height:45vh;overflow:auto;overflow-wrap:anywhere;padding:11px 15px;border:1px solid #8884;border-radius:16px;font:500 14px/1.4 system-ui;box-shadow:0 6px 28px #0002;background:' +
      (dark() ? '#1b1d20;color:white' : 'white;color:#111820')
    el.textContent = message
    document.body.append(el)
    el.showPopover()
    el.style.cssText += ';bottom:24px;left:50%;transform:translateX(-50%)'
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      el.animate([{opacity:0,transform:'translateX(-50%) scale(.97)'},{opacity:1,transform:'translateX(-50%)'}],{duration:140,easing:'cubic-bezier(.23,1,.32,1)'})
    setTimeout(() => { if (toast === el) dismiss() },3300)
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
    if (busy) return
    if (!ctx.valid() || document.querySelector(dialog+','+menu)) return
    const saved=state(el)
    if (saved===null) return note('Check bookmark status on X')
    if (saved) launch(ctx)
    else changeBookmark(ctx,true)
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
      forwarding=el
      try { el.click() } finally { forwarding=null }
      await until(ctx,()=>state(ctx.mark())===save)
      await wait(180)
      if (!ctx.valid() || state(ctx.mark())!==save) throw Error()
      if (save && !ctx.skipPicker) openAfter=true
    } catch {
      note('Unconfirmed · Check All Bookmarks')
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
      const {name,row,pressed,checked,additive}=choice
      const find = (panel,key)=>one(rows(panel).filter(el=>label(el)===key))
      if (find(box,name)!==row || !['true','false'].includes(pressed) ||
          row.getAttribute('aria-pressed')!==pressed) throw Error()
      const previous = checked || additive ? [] : choice.previous
      const selected = el=>el?.getAttribute('aria-pressed')==='true'
      if (previous.some(key=>!selected(find(box,key)))) throw Error()

      // X may close the native dialog after each change. Re-read its state
      // before every write, especially before releasing an old assignment.
      let current=box
      async function toggle(key,on) {
        const target=find(current,key)
        if (!ctx.valid() || ctx.cancelled || state(ctx.mark())!==true ||
            location.pathname!==ctx.route || one(all(dialog))!==current ||
            target?.getAttribute('aria-pressed')!==String(!on)) throw Error()
        sent=true
        target.click()
        await wait(380)
        if (!ctx.valid() || ctx.cancelled) throw Error()
        if (!visible(current)) {
          await until(ctx,()=>location.href===ctx.page && !document.querySelector(dialog))
          current=await open()
        }
        await until(ctx,()=>location.pathname===ctx.route && visible(current) &&
          state(ctx.mark())===true && find(current,key)?.getAttribute('aria-pressed')===String(on))
      }
      await toggle(name,!checked)
      for (const key of previous) {
        if (!selected(find(current,name))) throw Error()
        if (find(current,key)?.getAttribute('aria-pressed')==='false') continue
        await toggle(key,false)
        if (!selected(find(current,name))) throw Error()
      }
    } catch {
      if (!ctx.cancelled || sent) note(sent?'Unconfirmed · Check the folder on X':'Use Share → Bookmark to Folder on X')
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
          :host{color-scheme:${night?'dark':'light'};font:13px/1.3 system-ui}
          button{display:flex;align-items:center;gap:8px;box-sizing:border-box;color:inherit;background:none;font:inherit;border:0;width:100%;padding:0 8px;height:30px;text-align:start;border-radius:7px;cursor:pointer;outline:none}
          header{padding-bottom:3px;border-bottom:1px solid #8883;font-weight:550}
          button:after{content:"";box-sizing:border-box;flex:none;width:14px;height:14px;border:1px solid #8889;border-radius:4px}
          button[aria-pressed=true]:after{content:"✓";background:#087dcc;color:white;border:0;text-align:center;font:bold 11px/14px system-ui}
          footer{display:flex;align-items:center;gap:8px;padding:5px 5px 1px;border-top:1px solid #8883;font-size:11px;white-space:nowrap}
          footer span{opacity:.8}
          kbd{font:inherit;font-weight:550;background:#8882;border:1px solid #8883;border-radius:4px;padding:0 3px}
          bdi,output{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
          output{color:${night?'#8cd1ff':'#005b98'}}
          button:disabled{opacity:.5;cursor:default}
          button:enabled:hover{background:#8881}
          button:focus{background:${night?'#ffffff20':'#10182010'}}
          section{outline:none;max-height:min(240px,calc(100dvh - 94px));overflow:auto;overscroll-behavior:contain;margin:3px 0;scrollbar-width:thin}
          small{display:block;padding:6px 8px;opacity:.7;font-size:12px}
        </style>
        <header><button type="button" aria-pressed="true" title="Remove bookmark"><bdi>All Bookmarks</bdi></button></header>
        <section role="group" aria-label="Folders" tabindex="-1"></section>
        <footer><output aria-live="polite"></output><span></span><span title="Keep existing folders"><kbd>⌥↵</kbd> Add</span></footer>`
      const list=shadow.querySelector('section')
      const echo=shadow.querySelector('output')
      const action=shadow.querySelector('footer span')
      const add=shadow.querySelector('footer span:last-child')
      const allBookmarks=shadow.querySelector('header button')
      allBookmarks.onclick=e=>{if (!e.altKey) finish({remove:true})}
      panel.style.cssText = 'position:fixed;inset:auto;margin:0;box-sizing:border-box;max-height:calc(100dvh - 12px);padding:5px;width:min(244px,calc(100vw - 12px));border:1px solid #8884;border-radius:13px;box-shadow:0 8px 32px #0003;background:' +
        (night?'#191b1e;color:#f5f6f7':'white;color:#101419')
      const siblings = [...box.children].filter(node=>!node.inert)
      for (const node of siblings) node.inert=true
      box.append(panel)
      panel.showPopover()
      let entries=[], duplicate, saved, buttons=[], query=ctx.query||'', reset
      const focus=button=>{
        button.focus({preventScroll:true})
        if (button===allBookmarks) list.scrollTop=0
        else if (button!==list) button.scrollIntoView({block:'nearest'})
      }
      function hints() {
        const active=shadow.activeElement
        const checked=active?.ariaPressed==='true'
        const verb=active===allBookmarks?'Unsave':checked?'Uncheck':entries.some(e=>e.checked)?'Move':'Save'
        action.innerHTML=active===list?'':'<kbd>↵</kbd> '+verb
        add.hidden=checked || active===list
        if (!query) echo.innerHTML='<kbd>↑↓</kbd>'
      }
      shadow.addEventListener('focusin',hints)
      function clearQuery() {
        clearTimeout(reset)
        query=''
        hints()
      }
      function jump() {
        clearTimeout(reset)
        const term=query.toLowerCase()
        const folders=buttons.slice(1)
        const match=folders.find(b=>b.textContent.toLowerCase().startsWith(term)) ||
          folders.find(b=>b.textContent.toLowerCase().includes(term))
        echo.textContent=match?query:'No match'
        focus(match||list)
        reset=setTimeout(clearQuery,1100)
      }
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
        watcher.disconnect()
        clearInterval(timer)
        clearTimeout(reset)
        window.removeEventListener('click',outside,true)
        window.removeEventListener('resize',position)
        panel.remove()
        for (const node of siblings) node.inert=false
        resolve(choice)
      }
      function draw() {
        const fragment = document.createDocumentFragment()
        const previous=entries.filter(item=>item.checked).map(item=>item.name)
        const prior=shadow.activeElement
        for (const entry of entries) {
          const {name,checked,pressed}=entry
          const button=document.createElement('button')
          button.innerHTML='<bdi></bdi>'
          button.lastChild.textContent=name
          button.setAttribute('aria-pressed',String(checked))
          button.disabled=duplicate.has(name) || !['false','true'].includes(pressed)
          button.title=button.disabled?'Check this folder in X':(checked?'Remove from ':previous.length?'Move to ':'Add to ')+name
          button.onclick=e=>{if (!e.altKey || !checked) finish({...entry,previous,additive:e.altKey})}
          fragment.append(button)
        }
        if (!fragment.children.length) {
          const msg=document.createElement('small')
          msg.textContent='No folders yet'
          fragment.append(msg)
        }
        list.replaceChildren(fragment)
        buttons=[allBookmarks,...all('button:enabled',list)]
        if (query) jump()
        else if (prior!==allBookmarks) focus(buttons.slice(1).find(b=>b.textContent===prior?.textContent)||buttons[1]||list)
        hints()
      }
      shadow.addEventListener('keydown',e=>{
        e.stopPropagation()
        if (e.isComposing) return
        const key=e.key
        const active=shadow.activeElement
        const index=buttons.indexOf(active)
        const down=key==='ArrowDown' || (e.ctrlKey && key==='n')
        const up=key==='ArrowUp' || (e.ctrlKey && key==='p')
        if (key==='Escape' || key==='Tab') finish()
        else if (up || down || key==='Home' || key==='End') {
          clearQuery()
          const step=e.altKey?Math.max(1,Math.floor(list.clientHeight/30)):1
          let next=index<0?0:index+(down?step:-step)
          if (key==='Home' || (up && e.metaKey)) next=0
          if (key==='End' || (down && e.metaKey)) next=buttons.length-1
          focus(buttons[Math.max(0,Math.min(buttons.length-1,next))])
        } else if (e.metaKey || e.ctrlKey) return
        else if (key==='Enter' || (key===' ' && !query)) {
          if (!e.repeat && index>=0 && !(e.altKey && active.ariaPressed==='true'))
            active.dispatchEvent(new MouseEvent('click',{altKey:e.altKey,bubbles:true}))
        } else if (key==='Backspace') {
          query=query.slice(0,-1)
          if (query) jump()
          else clearQuery()
        } else if (!e.altKey && key.length===1) {
          query+=key
          jump()
        } else return
        e.preventDefault()
      })
      readFolders()
      window.addEventListener('click',outside,true)
      window.addEventListener('resize',position)
    })
  }
})()
