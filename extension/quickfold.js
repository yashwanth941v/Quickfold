(() => {
  const all = (selector, root = document) => [...root.querySelectorAll(selector)]
  const visible = el => el?.isConnected && el.getClientRects().length && el.checkVisibility()
  const one = items => items.length === 1 ? items[0] : null
  const label = el => el.innerText.trim()
  const share = 'button[aria-label="Share"],[role="button"][aria-label="Share"]'
  const bookmark = 'button:is([data-testid="bookmark"],[data-testid="removeBookmark"],[aria-label="Bookmark"],[aria-label="Remove bookmark"],[aria-label="Bookmarked"],[aria-label$=". Bookmark" i],[aria-label$=". Bookmarked" i],[aria-label$=". Remove bookmark" i])'
  const dialog = '[role="dialog"]', menu = '[role="menu"]'
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  const dark = () => Number(getComputedStyle(document.body).backgroundColor.match(/\d+/)?.[0]) < 125
  const statusId = path => path.match(/^\/(?:[\w]+|i\/web)\/status\/(\d+)\/?$/)?.[1]
  const mediaId = () => statusId(location.pathname.match(/^(.*)\/(?:photo|video)\/\d+\/?$/)?.[1] || '')
  const attributed=new Map()
  const previous=new WeakMap()
  const own = (post,selector) => all(selector,post).filter(el=>el.closest('article')===post)
  const getMark = post => one(own(post,bookmark).filter(visible))
  const counted = /^[\d,.]+[kmb]?\s+bookmarks?\.\s+/i
  function identity(post,detail=mediaId() || statusId(location.pathname)) {
    // A quote can precede the main timestamp on detail pages.
    const links=own(post,'a[href*="/status/"]').filter(a=>statusId(a.pathname) &&
      !a.parentElement.closest('[role=link],[data-testid=tweetText]'))
    const timed=links.filter(a=>a.querySelector('time'))
    const ids=[...new Set((timed.length?timed:links).map(a=>statusId(a.pathname)))]
    if (ids.length) return one(ids)
    // Only the expanded toolbar can borrow the page ID. Keep it while X
    // temporarily navigates to the folder dialog.
    if (detail && counted.test(getMark(post)?.ariaLabel)) return detail
  }
  const state = el => {
    if (!el || el.matches(':disabled,[aria-disabled=true]')) return null
    const name = el.getAttribute('aria-label')?.trim().replace(counted,'').toLowerCase()
    const on = el.getAttribute('aria-pressed')
    if ((name === 'remove bookmark' || name === 'bookmarked') && on !== 'false' && el.dataset.testid !== 'bookmark') return true
    if (name === 'bookmark' && on !== 'true' && el.dataset.testid !== 'removeBookmark') return false
    return null
  }

  const css = document.createElement('style')
  // Pre-arm the mask before X creates a portal. Opacity preserves layout and
  // innerText. The picker lives in the browser top layer, not the portal paint.
  css.textContent = `
    /* The backdrop can be a sibling inside a portal outside #layers.
       Hide the dialog branch only, stopping before the feed or alerts. */
    html.qf-mask :is(div,section):has([role=dialog]):not(:has(article,main,[role=alert],[data-testid=toast])),
    html.qf-mask #layers > div:has([role=menu],[data-testid=Dropdown]):not(:has(article,[role=alert],[data-testid=toast])),
    html.qf-mask :is([role=menu],[role=dialog]:not(:has(article)),[data-testid=Dropdown]),
    html.qf-mask [data-testid=mask]:not(:has(article)),
    html.qf-mask #layers [aria-modal=true]:has([role=dialog]):not(:has(article)) {
      opacity:0!important; pointer-events:none!important; transition:none!important
    }
    button.qf-mark:is(:hover,.qf-saved),button.qf-mark:is(:hover,.qf-saved) * {
      color:var(--qf-accent)!important
    }
    button.qf-mark:hover {
      background-color:color-mix(in srgb,var(--qf-accent) 21%,transparent)!important;
      border-radius:999px!important
    }
    button.qf-mark:hover div:has(+ svg){background-color:transparent!important}
    .qf-panel {pointer-events:auto!important}
    .qf-shield{position:fixed;inset:0;z-index:2147483647;background:transparent;pointer-events:auto}
    .qf-shield::before{content:"";position:absolute;left:var(--x);top:var(--y);width:var(--w);height:var(--h);cursor:pointer}
    html.qf-mask .qf-dimmer{opacity:0!important;transition:none!important;pointer-events:none!important}
    html.qf-mask #layers,html.qf-mask #layers::before,html.qf-mask #layers::after,
    html.qf-mask #layers > div:has([role=dialog]):not(:has(article)){background:transparent!important;backdrop-filter:none!important;box-shadow:none!important}
    .qf-panel::backdrop, html.qf-mask dialog::backdrop {background:transparent!important;backdrop-filter:none!important}
    html.qf-views .qf-empty{display:none!important}
    html.qf-views [role=group]:has(.qf-empty){justify-content:space-between!important}
    html.qf-views [role=group]:has(.qf-empty)>div:not(.qf-empty){flex:0 0 auto!important}

    html.qf-views button:has(+ .qf-meter){display:none!important}
    .qf-meter{display:none}
    html.qf-views button + .qf-meter{display:inline-flex;align-items:center;gap:5px;align-self:center;font:13px system-ui;font-variant-numeric:tabular-nums}
  `
  document.head.append(css)

  let views = false
  const storage = globalThis.chrome?.storage
  // Keep color attribution separate from folder state. One key per save
  // lets tabs update different posts without overwriting each other's history.
  const account=(doc=document)=>doc.querySelector('a[data-testid="AppTabBar_Profile_Link"],nav a[aria-label="Profile"]')
    ?.pathname.match(/^\/(\w+)\/?$/)?.[1].toLowerCase() || ''
  let owner=''
  async function colorKey(user,id) {
    const data=new TextEncoder().encode(user+':'+id)
    const digest=await crypto.subtle.digest('SHA-256',data)
    return 'violet.'+btoa(String.fromCharCode(...new Uint8Array(digest)))
  }
  async function colorRecord(id,value) {
    const entry={value:value===true}
    attributed.set(id,entry)
    if (!owner || !storage) return
    try {
      const key=await colorKey(owner,id)
      if (attributed.get(id)!==entry) return
      entry.key=key
      if (value===true) await storage.local.set({[key]:true})
      else if (value===false) await storage.local.remove(key)
      else {
        const result=await storage.local.get(key)
        if (attributed.get(id)!==entry) return
        entry.value=result[key]===true
        if (entry.value) scan()
      }
    } catch {
      // A storage failure must never block a bookmark or cause a retry.
    }
  }
  function setViews(value) {
    views = value === true
    document.documentElement.classList.toggle('qf-views',views)
    scan()
  }
  storage?.local.get({views:false}).then(data => setViews(data.views))
  storage?.onChanged.addListener((changes,area) => {
    if (area!=='local') return
    if (changes.views) setViews(changes.views.newValue)
    let changed=false
    for (const [id,entry] of attributed) {
      if (!entry.key || !changes[entry.key]) continue
      attributed.set(id,{key:entry.key,value:changes[entry.key].newValue===true})
      changed=true
    }
    if (changed) scan()
  })

  function meter(post) {
    const grok = one(all('button[aria-label="Explain this post"],button[aria-label="Explain this post with Grok"]',post))
    let el = post.querySelector('.qf-meter')
    const row = grok?.closest('[role=group]')
    const enabled=views && row && !row.querySelector('a[href$="/analytics"]')
    const raw = enabled && row.getAttribute('aria-label')?.match(/([0-9][0-9,.]*[KMB]?)\s+views?\b/i)?.[1]
    // Collapse a dedicated wrapper as well as the icon. Never hide a sibling action.
    let empty=null
    if (enabled && !raw) {
      empty=grok
      while (empty.parentElement!==row && empty.parentElement.childElementCount===1) empty=empty.parentElement
    }
    for (const old of all('.qf-empty',post)) if (old!==empty) old.classList.remove('qf-empty')
    empty?.classList.add('qf-empty')
    if (!enabled || !raw) return el?.remove()
    const count = /^[\d,]+$/.test(raw)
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
    const title = raw + ' views'
    if (el.title !== title) {
      el.title = title
      el.setAttribute('aria-label',title)
    }
  }

  function scan() {
    const user=account()
    if (owner!==user) {
      attributed.clear()
      owner=user
    }
    const accent=dark()?'#b79aff':'#7c3aed'
    for (const el of all('article ' + bookmark)) {
      const post = el.closest('article')
      const id=post && identity(post), saved=state(el)
      const last=previous.get(el)
      if (id && saved===true && !attributed.has(id)) colorRecord(id)
      if (id && last?.owner===owner && last.id===id && last.saved && saved===false && attributed.get(id)?.value) colorRecord(id,false)
      previous.set(el,{id,saved,owner})
      el.classList.toggle('qf-mark',!!id && saved!==null)
      el.classList.toggle('qf-saved',saved===true && attributed.get(id)?.value===true)
      if (!id) continue
      if (el.style.getPropertyValue('--qf-accent')!==accent) el.style.setProperty('--qf-accent',accent)
      // Keep the edit hint accessible without adding a second hover tooltip.
      const hint = state(el) ? 'Edit bookmark folders' : 'Save bookmark'
      if (el.ariaDescription !== hint) el.ariaDescription = hint
      meter(post)
    }
  }
  let pending = false, busy
  new MutationObserver(() => {
    if (!pending) requestAnimationFrame(() => { pending = false; scan() })
    pending = true
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['href','aria-label','aria-pressed','data-testid']})
  scan()

  function place(el, rect) {
    const left = Math.max(6,Math.min(innerWidth-el.offsetWidth-6,rect.right-el.offsetWidth))
    const above = rect.bottom + 10 + el.offsetHeight > innerHeight && rect.top > innerHeight - rect.bottom
    const top = above ? rect.top - el.offsetHeight - 7 : rect.bottom + 7
    el.style.left = left + 'px'
    el.style.top = Math.max(6,Math.min(innerHeight-el.offsetHeight-6,top)) + 'px'
    el.style.transformOrigin = above ? 'bottom right' : 'top right'
  }
  function context(el) {
    const post = el?.closest('article')
    if (!post || el !== getMark(post)) return
    const detail=mediaId() || statusId(location.pathname), page=location.href
    const id=identity(post,detail)
    if (!id) return
    const user=account()
    const route = '/i/bookmarks/add/' + id
    // The media sidebar is itself a dialog. Only exempt the containing
    // viewer for this exact post, never a composer or a second modal.
    const viewer=mediaId()===id ? post.closest(dialog) : null
    const media=!!mediaId()
    if (media && (!viewer || id!==detail)) return
    const ctx={post,id,page,route,viewer,detail,rect:el.getBoundingClientRect(),
      dialogs:()=>all(dialog).filter(box=>box!==ctx.viewer),
      blocked:()=>ctx.dialogs().length || document.querySelector(menu),
      mark:()=>getMark(ctx.post),
      valid:()=>!document.hidden && user===account() && (viewer
        ? location.href===page && viewer.isConnected && viewer.contains(post) && identity(post,detail)===id
        : (location.href===page || location.pathname===route) &&
          (ctx.inFolder || (ctx.post.isConnected && identity(ctx.post,detail)===id)))
    }
    ctx.restore=()=>{
      if (location.href!==page || ctx.blocked()) return false
      const root=document
      const matches=article=>visible(article) && identity(article,detail)===id && state(getMark(article))===true
      const next=root.contains(ctx.post) && matches(ctx.post) ? ctx.post :
        one(all('article',root).filter(article=>!article.parentElement.closest('article,aside') && matches(article)))
      if (!next) return false
      ctx.post=next
      ctx.rect=ctx.mark().getBoundingClientRect()
      ctx.inFolder=false
      return true
    }
    return ctx
  }

  function fullyVisible(post,rect) {
    const {top,bottom,left,right,width,height}=rect
    if (top<0 || left<0 || bottom>innerHeight || right>innerWidth || width<2 || height<2) return false
    // Test the edges too. X's sticky tab bar can cover an otherwise in-bounds post.
    const x=(left+right)/2
    return [top+1,(top+bottom)/2,bottom-1].every(y=>post.contains(document.elementFromPoint(x,y)))
  }

  function shortcutPost(detail) {
    const root=mediaId() ? one(all(dialog)) : document.querySelector('[data-testid=primaryColumn]') || document.querySelector('main')
    if (!root) return
    const posts=all('article',root).filter(post=>!post.parentElement.closest('article,aside') && visible(post))
    if (detail) return one(posts.filter(post=>identity(post,detail)===detail))
    return posts.map(post=>({post,rect:post.getBoundingClientRect()}))
      .filter(({post,rect})=>fullyVisible(post,rect) && getMark(post))
      .sort((a,b)=>a.rect.top-b.rect.top)[0]?.post
  }

  // Leave editing, picker typeahead and X's G then B navigation alone.
  let prefixUntil=0
  window.addEventListener('keydown',e=>{
    if (busy || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey ||
        e.composedPath().some(el=>el.isContentEditable || el.matches?.('input,textarea,select,[role=textbox],[role=searchbox],[role=combobox]'))) return
    const key=e.key.toLowerCase()
    const prefix=performance.now()<prefixUntil
    prefixUntil=key==='g'?performance.now()+1000:0
    if (key!=='b' || prefix || document.hidden || document.querySelector(menu) || (document.querySelector(dialog) && !mediaId())) return
    const detail=mediaId() || statusId(location.pathname)
    if (!detail && !['/','/home','/home/'].includes(location.pathname)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (e.repeat) return
    const post=shortcutPost(detail)
    const el=post && getMark(post)
    if (el) activate(context(el))
  },true)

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
    // A changing viewer can briefly have two matching controls. Never let
    // that turn an edit click into X's native unsave.
    if (!ctx && !(mediaId() && el.closest(dialog) && state(el)!==false)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    activate(ctx)
  },true)

  function activate(ctx) {
    if (!ctx || busy || !ctx.valid() || ctx.blocked()) return
    const saved=state(ctx.mark())
    if (saved===true) launch(ctx)
    else if (saved===false) changeBookmark(ctx,true)
  }

  async function until(ctx,read) {
    for (let i=0; i<100 && ctx.valid() && !ctx.cancelled; i++) {
      const value = read()
      if (value) return value
      await wait(32)
    }
    throw Error('Unavailable')
  }
  // A fresh bookmark only confirms All Bookmarks. X can replay old checks
  // even after an unchecked read. Trust only folder changes observed since
  // this save, and still require the current X row to agree.
  const freshSaves=new Map()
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
          ctx.blocked()) throw Error()
      // Arm before the click in case X replaces the timeline row mid-save.
      if (save) freshSaves.set(ctx.id,new Set())
      forwarding=el
      try { el.click() } finally { forwarding=null }
      await until(ctx,()=>state(ctx.mark())===save)
      if (!save) await wait(180)
      if (!ctx.valid() || state(ctx.mark())!==save) throw Error()
      colorRecord(ctx.id,save)
      scan()
      if (save) openAfter=!ctx.skipPicker
      else freshSaves.delete(ctx.id)
    } catch {
      // X owns notifications. Never retry an ambiguous bookmark toggle.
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
  // Follow X's own permalink once. Never replay the save on the detail page.
  async function toDetail(ctx) {
    const link=own(ctx.post,'a[href*="/status/"]').find(a=>visible(a) &&
      a.origin===location.origin && statusId(a.pathname)===ctx.id && (!a.target || a.target==='_self'))
    if (!link || state(ctx.mark())!==true) return
    const user=account()
    const cancel=e=>{ if (e.type==='pointerdown' || e.key==='Escape') ctx.cancelled=true }
    window.addEventListener('pointerdown',cancel,true)
    window.addEventListener('keydown',cancel,true)
    try {
      link.click()
      for (let i=0;i<100 && !ctx.cancelled && !document.hidden && user===account();i++) {
        if (statusId(location.pathname)===ctx.id) {
          if (!document.querySelector(dialog)) {
            const post=shortcutPost(ctx.id)
            const next=post && context(getMark(post))
            if (next?.id===ctx.id && state(next.mark())===true &&
                own(post,share).some(visible)) return next
          }
        } else if (location.href!==ctx.page) return
        await wait(32)
      }
    } finally {
      window.removeEventListener('pointerdown',cancel,true)
      window.removeEventListener('keydown',cancel,true)
    }
  }
  async function launch(ctx) {
    if (!ctx.valid() || ctx.blocked()) return
    busy = ctx
    if (ctx.viewer) {
      try { ctx=await toDetail(ctx) } finally { busy=null }
      if (!ctx) return
      return launch(ctx)
    }
    let sent = false, choosing = false, owned, remove = false
    const mask = document.documentElement.classList
    const interrupt = e => {
      if (choosing || !e.isTrusted) return
      if (e.composedPath().some(el=>el.classList?.contains('qf-panel')) && e.type==='pointerdown') return
      if ((sent || e.key==='Enter' || e.key===' ') && e.type==='keydown' && e.key!=='Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        return
      }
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
      const button = one(own(ctx.post,share).filter(visible))
      if (!button || location.href!==ctx.page || ctx.blocked()) throw Error()
      button.click()
      const item = await until(ctx,()=>one(all('[role=menuitem]').filter(el=>visible(el) && /^Bookmark to Folder$/i.test(label(el)))))
      if (!ctx.valid() || ctx.cancelled) throw Error()
      ctx.menuStyle=measureMenu(item)
      if (state(ctx.mark())!==true) throw Error()
      ctx.inFolder=true
      item.click()
      ctx.closed=null
      owned = await until(ctx,()=>one(ctx.dialogs().filter(box=>location.pathname===ctx.route && visible(box) &&
        /Add to Folder/i.test(label(box)) && /All Bookmarks/i.test(label(box)) &&
        (rows(box).length || /Create a new Bookmark Folder/i.test(label(box))))))
      // X sends the shell before folder rows. Never paint that intermediate state.
      const deadline=performance.now()+3200
      while (performance.now()<deadline && !rows(owned).length) {
        if (!ctx.valid() || ctx.cancelled || !visible(owned)) throw Error()
        await wait(32)
      }
      return owned
    }
    function closeOwned() {
      if (location.pathname!==ctx.route || !ctx.valid()) return
      const box = owned?.isConnected ? owned : one(ctx.dialogs().filter(el=>/Add to Folder/i.test(label(el))))
      if (!box || box===ctx.closed) return
      const close=one(all(':is(button,[role=button]):is([aria-label="Close" i],[data-testid="app-bar-close"])',box).filter(visible))
      if (!close) return
      ctx.closed=box
      close.click()
    }
    // A rapid re-save can leave X's current tab reporting an old check.
    // Only a disputed selection needs an independent copy of X's folder UI.
    let frame
    function freshDialog() {
      const doc=frame?.contentDocument
      if (!doc || doc.location.pathname!==ctx.route || !account() || account(doc)!==account() ||
          ctx.blocked() || location.href!==ctx.page || state(ctx.mark())!==true) return
      const box=one(all(dialog,doc).filter(visible))
      if (box && /Add to Folder/i.test(label(box)) && /All Bookmarks/i.test(label(box))) return box
    }
    async function freshSheet(name) {
      if (!ctx.valid() || ctx.cancelled || ctx.blocked() || state(ctx.mark())!==true) throw Error()
      frame?.remove()
      frame=document.createElement('iframe')
      frame.inert=true
      frame.tabIndex=-1
      frame.setAttribute('aria-hidden','true')
      frame.setAttribute('sandbox','allow-same-origin allow-scripts')
      frame.style.cssText='position:fixed;inset:0;width:1100px;height:750px;opacity:0;pointer-events:none;border:0'
      frame.src=ctx.route
      document.body.append(frame)
      return until(ctx,()=>{
        const box=freshDialog()
        if (box && one(rows(box).filter(row=>label(row)===name))) return box
      })
    }
    // Closing the native dialog releases its overlay, focus trap and scroll lock.
    async function snapshot(box) {
      const confirmed=freshSaves.get(ctx.id)
      const folders=rows(box).map(row=>{
        const name=label(row), pressed=row.getAttribute('aria-pressed')
        if (pressed==='false') confirmed?.delete(name)
        const uncertain=pressed==='true' && confirmed?.has(name)===false
        return {name,pressed,uncertain,checked:!uncertain && pressed==='true'}
      })
      if (frame) return folders
      closeOwned()
      await until(ctx,ctx.restore)
      if (!ctx.valid() || state(ctx.mark())!==true) throw Error()
      mask.remove('qf-mask')
      return folders
    }
    // Some layouts put a separate scrim at the root, outside the dialog branch.
    const dimmers=new Set()
    function hideBackdrop() {
      if (location.pathname!==ctx.route || !ctx.valid()) return
      const box=one(ctx.dialogs())
      if (!box) return
      for (let node=box;node && node!==document.body;node=node.parentElement) {
        for (const el of node.parentElement.children) {
          if (el===node || el.contains(ctx.post) || dimmers.has(el) || !el.matches('div:not(.qf-shield,.qf-panel),section')) continue
          const rect=el.getBoundingClientRect()
          if (rect.width<innerWidth-2 || rect.height<innerHeight-2 || rect.top>1 || rect.left>1) continue
          if (el.matches('[role=alert],[data-testid=toast]') || el.querySelector('article,main,button,[role=alert],[data-testid=toast]')) continue
          if (!['fixed','absolute'].includes(getComputedStyle(el).position)) continue
          el.classList.add('qf-dimmer')
          dimmers.add(el)
        }
      }
    }
    const portals=new MutationObserver(records=>{
      if (records.some(record=>record.addedNodes.length && !ctx.post.contains(record.target))) hideBackdrop()
    })
    // One hit surface across Share, the picker and the final X write. Only
    // the original bookmark hit area keeps the hand cursor.
    const shield=document.createElement('div')
    shield.className='qf-shield'
    shield.setAttribute('aria-hidden','true')
    const {left,top,width,height}=ctx.rect
    shield.style.cssText=`--x:${left}px;--y:${top}px;--w:${width}px;--h:${height}px`
    document.body.append(shield)

    // X restores Share focus whenever its dialog closes. Release that focus
    // before paint, without changing normal keyboard focus anywhere else.
    const releaseToolbar=()=>{
      const el=document.activeElement
      if (ctx.post.contains(el) && (el.matches(share) || el===ctx.mark())) el.blur()
    }
    const onFocus=e=>{
      if (!ctx.post.contains(e.target)) return
      queueMicrotask(()=>{
        if (document.activeElement!==e.target || !shield.isConnected) return
        releaseToolbar()
        if (document.activeElement===document.body && choosing) ctx.restoreRow?.()
      })
    }
    document.addEventListener('focus',onFocus,true)
    releaseToolbar()
    portals.observe(document.body,{subtree:true,childList:true})
    mask.add('qf-mask')
    window.addEventListener('keydown',interrupt,true)
    window.addEventListener('pointerdown',interrupt,true)
    try {
      const initial=await snapshot(await open())
      choosing = true
      remove=await picker(initial,ctx,update)
    } catch {
      // Release the picker without a second notification or another write.
    } finally {
      window.removeEventListener('keydown',interrupt,true)
      window.removeEventListener('pointerdown',interrupt,true)
      closeOwned()
      for (let i=0;i<15 && ctx.valid() && (owned?.isConnected || location.pathname===ctx.route);i++) await wait(20)
      portals.disconnect()
      for (const el of dimmers) el.classList.remove('qf-dimmer')
      mask.remove('qf-mask')
      document.removeEventListener('focus',onFocus,true)
      releaseToolbar()
      shield.remove()
      busy = null
      if (remove && ctx.valid()) await changeBookmark(ctx,false)
    }
    async function update(choice) {
      try {
        return await applyChoice(choice)
      } finally {
        frame?.remove()
        frame=null
      }
    }
    async function applyChoice(choice) {
      choosing=false
      if (!ctx.valid() || state(ctx.mark())!==true) throw Error()
      if (location.href!==ctx.page || ctx.blocked()) throw Error()
      if (choice.remove) return
      const fresh=choice.uncertain && !!account()
      if (!fresh) mask.add('qf-mask')
      const box=fresh ? await freshSheet(choice.name) : await open()
      const {name,pressed,checked,additive}=choice
      const find = (panel,key)=>one(rows(panel).filter(el=>label(el)===key))
      if (choice.uncertain) {
        // Never toggle a positive, even in a new document.
        if (find(box,name)?.ariaPressed!=='false') {
          const folders=await snapshot(box)
          choosing=true
          return folders
        }
      } else if (!['true','false'].includes(pressed) ||
          find(box,name)?.getAttribute('aria-pressed')!==pressed) throw Error()
      const previous = checked || additive ? [] : choice.previous
      const selected = el=>el?.getAttribute('aria-pressed')==='true'
      if (previous.some(key=>!selected(find(box,key)))) throw Error()

      // X may close the native dialog after each change. Re-read its state
      // before every write, especially before releasing an old assignment.
      let current=box
      const sameSheet=()=>fresh ? freshDialog()===current : ctx.inFolder && location.pathname===ctx.route && one(ctx.dialogs())===current
      async function toggle(key,on) {
        const target=find(current,key)
        if (!ctx.valid() || ctx.cancelled ||
            (ctx.post.isConnected && (identity(ctx.post,ctx.detail)!==ctx.id || state(ctx.mark())!==true)) ||
            !sameSheet() ||
            target?.getAttribute('aria-pressed')!==String(!on)) throw Error()
        sent=true
        target.click()
        await wait(fresh ? 850 : 380)
        if (!ctx.valid() || ctx.cancelled) throw Error()
        if (fresh) current=await freshSheet(key)
        else if (!visible(current)) {
          await until(ctx,ctx.restore)
          current=await open()
        }
        await until(ctx,()=>visible(current) && sameSheet() && find(current,key)?.getAttribute('aria-pressed')===String(on))
        const confirmed=freshSaves.get(ctx.id)
        if (on) confirmed?.add(key)
        else confirmed?.delete(key)
      }
      await toggle(name,!checked)
      for (const key of previous) {
        if (!selected(find(current,name))) throw Error()
        if (find(current,key)?.getAttribute('aria-pressed')==='false') continue
        await toggle(key,false)
        if (!selected(find(current,name))) throw Error()
      }
      const folders=additive ? await snapshot(current) : null
      sent=false
      choosing=true
      return folders
    }
  }
  // Measure layout before X unmounts Share. offsetWidth/Height ignore its opening transform.
  function measureMenu(item) {
    const text=all('span',item).reverse().find(el=>label(el)===label(item)) || item
    const type=getComputedStyle(text), row=getComputedStyle(item)
    const result={
      fontFamily:type.fontFamily, fontSize:type.fontSize, fontWeight:type.fontWeight,
      lineHeight:type.lineHeight, letterSpacing:type.letterSpacing, color:type.color,
      fontStyle:type.fontStyle, fontFeatureSettings:type.fontFeatureSettings,
      '--row-height':(item.offsetHeight||40)+'px',
      '--shape':row.cornerShape||'round',
      '--row-radius':parseFloat(row.borderRadius)?row.borderRadius:'11px',
      '--inset':parseFloat(row.paddingInlineStart)?row.paddingInlineStart:'12px'
    }
    const icon=item.querySelector('svg')
    if (icon) {
      // The Share icon can sit inside a transformed wrapper while the menu opens.
      // Use its layout margin rather than the animated distance between glyphs.
      const margin=parseFloat(getComputedStyle(icon).marginInlineEnd)
      result['--gap']=(margin>0 && margin<=16?margin:12)+'px'
      result['--icon']=getComputedStyle(icon).width
    }
    for (let el=item.parentElement; el && el!==document.body; el=el.parentElement) {
      if (el.offsetWidth<150 || el.offsetWidth>420) continue
      const surface=getComputedStyle(el)
      if (el.matches(menu)) result.width=el.offsetWidth+'px'
      if (!parseFloat(surface.borderTopLeftRadius) || surface.backgroundColor==='rgba(0, 0, 0, 0)') continue
      Object.assign(result,{width:el.offsetWidth+'px',backgroundColor:surface.backgroundColor,
        borderRadius:surface.borderRadius,cornerShape:surface.cornerShape||'round',boxShadow:surface.boxShadow,border:surface.border})
      const pad=(el.clientWidth-item.offsetWidth)/2
      if (pad>=0 && pad<16) result.padding=pad+'px'
      break
    }
    return result
  }
  function picker(initial,ctx,update) {
    return new Promise((resolve,reject)=>{
      const panel = document.createElement('div')
      panel.className = 'qf-panel'
      panel.popover = 'manual'
      const shadow = panel.attachShadow({mode:'closed'})
      const night = dark()
      // Use locally installed SF Symbols on Mac, with portable keyboard labels elsewhere.
      const sf = navigator.platform.startsWith('Mac') && (() => {
        const probe=document.createElement('canvas').getContext('2d')
        if (!probe) return false
        probe.font='15px "SF Pro Text", system-ui'
        return probe.measureText('\u{100195}').width!==probe.measureText('\u{10fffd}').width
      })()
      const option = sf ? '\u{100195}' : '⌥'
      const arrows = sf ? '\u{10018f}' : '↑↓'
      shadow.innerHTML = `
        <style>
          :host{color-scheme:${night?'dark':'light'}}
          button{display:flex;align-items:center;gap:var(--gap,12px);box-sizing:border-box;color:inherit;background:none;font:inherit;border:0;width:100%;padding:0 var(--inset);height:var(--row-height);letter-spacing:inherit;font-feature-settings:inherit;text-align:start;border-radius:var(--row-radius);corner-shape:var(--shape);cursor:pointer;outline:none}
          button:before{content:"";box-sizing:border-box;flex:none;width:var(--icon,18px);height:var(--icon,18px);border:1px solid #8889;border-radius:4px}
          button[aria-pressed=true]:before{content:"✓";background:${night?'#e7e9ea':'#0f1419'};color:${night?'#141414':'white'};border:0;text-align:center;font:bold 13px/var(--icon,18px) system-ui}
          button[aria-pressed=mixed]:before{background:linear-gradient(currentColor,currentColor) center/55% 2px no-repeat;opacity:.6}
          header:after,footer:before{content:"";display:block;height:1px;background:#8883;margin-inline:var(--inset)}
          header:after{margin-block:3px}
          footer{position:relative;display:flex;align-items:center;justify-content:space-between;gap:4px;padding:8px var(--inset) 4px;font:500 11px/18px system-ui;white-space:nowrap}
          footer:before{position:absolute;inset:1px 0 auto}
          footer span:not([hidden]){display:inline-flex;align-items:center;gap:3px}
          footer:not(:has(output kbd)) span:last-child{display:none}
          footer span{opacity:.8}
          kbd{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;font:500 11px/1 "SF Pro Text",-apple-system,BlinkMacSystemFont,system-ui;min-width:17px;height:17px;padding:0 3px;letter-spacing:0;background:#8882;box-shadow:inset 0 0 0 1px #8883;border-radius:4px}
          output:has(kbd){flex:none;overflow:visible}
          bdi,output{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
          output{opacity:.82}
          button:disabled{opacity:.5;cursor:default}
          button{transition:none}
          :host(:not([aria-busy])) button:focus,
          button[aria-busy=true]{background:${night?'#222':'#f0f2f3'}}
          button[aria-busy=true]::after{content:"";flex:none;width:11px;height:11px;border:1.5px solid currentColor;border-right-color:transparent;border-radius:50%;opacity:.55;animation:spin .75s linear infinite}
          @keyframes spin{to{transform:rotate(1turn)}}
          @media(prefers-reduced-motion:reduce){button[aria-busy=true]::after{animation:none}}
          section{outline:none;max-height:min(320px,calc(100dvh - 116px));overflow:auto;overscroll-behavior:contain;margin:0;scrollbar-width:thin}
          small{display:block;padding:6px 8px;opacity:.7;font-size:12px}
        </style>
        <header><button type="button" aria-pressed="true" aria-description="Remove bookmark"><bdi>All Bookmarks</bdi></button></header>
        <section role="group" aria-label="Folders" tabindex="-1"></section>
        <footer><output aria-live="polite"></output><span></span><span title="Toggle this folder and keep the menu open"><kbd aria-label="Option Return">${option}↩︎</kbd> Stay</span></footer>`
      const list=shadow.querySelector('section')
      const echo=shadow.querySelector('output')
      const action=shadow.querySelector('footer span')
      const add=shadow.querySelector('footer span:last-child')
      const allBookmarks=shadow.querySelector('header button')
      allBookmarks.onclick=e=>{
        e.preventDefault()
        finish({remove:true})
      }
      panel.style.cssText = 'position:fixed;inset:auto;margin:0;box-sizing:border-box;max-height:calc(100dvh - 12px);padding:4px;width:204px;max-width:calc(100vw - 12px);border:1px solid #80808042;border-radius:17px;box-shadow:0 2px 8px #0001;background:' +
        (night?'#141414;color:#f7f7f7':'white;color:#101419')
      for (const [property,value] of Object.entries(ctx.menuStyle)) {
        if (property.startsWith('--')) panel.style.setProperty(property,value)
        else panel.style[property]=value
      }
      document.body.append(panel)
      panel.showPopover()
      let entries=[], duplicate, buttons=[], query=ctx.query||'', reset
      const focus=button=>{
        button.focus({preventScroll:true})
        if (button===allBookmarks) list.scrollTop=0
        else if (button!==list) {
          const row=button.getBoundingClientRect(), bounds=list.getBoundingClientRect()
          if (row.top<bounds.top) list.scrollTop-=bounds.top-row.top
          if (row.bottom>bounds.bottom) list.scrollTop+=row.bottom-bounds.bottom
        }
      }
      function hints() {
        const active=shadow.activeElement
        const checked=active?.ariaPressed==='true'
        const verb=active===allBookmarks?'Unsave':checked?'Uncheck':active?.ariaPressed==='mixed'?'Check':'Save'
        action.innerHTML=active===list?'':'<kbd>↩︎</kbd> '+verb
        add.hidden=active===allBookmarks || active===list
        if (!query) echo.innerHTML=`<kbd aria-label="Up and down">${arrows}</kbd>`
      }
      shadow.addEventListener('focusin',e=>{
        const row=e.target
        ctx.restoreRow=()=>{ if (row.isConnected && !updating) focus(row) }
        hints()
      })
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
      function readFolders(folders) {
        entries=folders
        const seen=new Set(['All Bookmarks'])
        duplicate=new Set()
        for (const {name} of entries) {
          if (seen.has(name)) duplicate.add(name)
          seen.add(name)
        }
        draw()
        position()
      }
      let done=false, updating=false
      const position = ()=>place(panel,ctx.rect)
      const outside = e => {
        if (!updating && !e.composedPath().includes(panel)) {
          e.preventDefault()
          e.stopImmediatePropagation()
          finish()
        }
      }
      const timer = setInterval(()=>{
        if (updating) return
        if (!ctx.valid() || location.href!==ctx.page || ctx.blocked() ||
            !visible(panel) || state(ctx.mark())!==true) finish()
      },100)
      async function finish(choice,row) {
        if (done || updating) return
        clearTimeout(reset)
        if (choice) {
          updating=true
          if (!choice.additive && !choice.uncertain) panel.remove()
          else {
            panel.setAttribute('aria-busy','true')
            row.setAttribute('aria-busy','true')
            if (choice.uncertain) {
              echo.textContent='Checking X…'
              action.textContent=''
            }
            ctx.resume=choice.name
          }
          try {
            const folders=await update(choice)
            if (folders && !ctx.cancelled && ctx.valid()) {
              query=''
              panel.removeAttribute('aria-busy')
              updating=false
              readFolders(folders)
              if (choice.uncertain && shadow.activeElement?.ariaPressed==='mixed') {
                echo.textContent='Unverified'
                action.innerHTML='<kbd>↩︎</kbd> Retry'
              }
              return
            }
          } catch (error) {
            reject(error)
          }
        }
        done=true
        clearInterval(timer)
        window.removeEventListener('click',outside,true)
        window.removeEventListener('resize',position)
        window.removeEventListener('scroll',onScroll,true)
        panel.remove()
        resolve(!!choice?.remove)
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
          button.setAttribute('aria-pressed',entry.uncertain?'mixed':String(checked))
          button.disabled=duplicate.has(name) || !['false','true'].includes(pressed)
          if (button.disabled) button.title='Open this folder on X'
          else if (entry.uncertain) button.ariaDescription='Folder status unknown. Select to check and save.'
          else button.ariaDescription=(checked?'Remove from ':'Save to ')+name
          button.onclick=e=>finish({...entry,previous,additive:e.altKey},button)
          fragment.append(button)
        }
        if (!fragment.children.length) {
          const msg=document.createElement('small')
          msg.textContent='No folders to show'
          fragment.append(msg)
        }
        list.replaceChildren(fragment)
        buttons=[allBookmarks,...all('button:enabled',list)]
        if (query) jump()
        else if (prior!==allBookmarks) focus(buttons.slice(1).find(b=>b.textContent===(ctx.resume||prior?.textContent))||buttons[1]||list)
        ctx.resume=null
        hints()
      }
      shadow.addEventListener('mousedown',e=>{
        if (!e.target.closest('button')) e.preventDefault()
      })
      for (const type of ['pointerdown','pointerup','mousedown','mouseup','click'])
        panel.addEventListener(type,e=>e.stopPropagation())
      // One active row for mouse and keyboard. Scrolling under a stationary
      // pointer must not undo an arrow-key step or scroll a partial row.
      shadow.addEventListener('pointermove',e=>{
        if (updating || e.pointerType==='touch' || !(e.movementX || e.movementY)) return
        const row=e.target.closest('button:enabled')
        if (!row || row===shadow.activeElement) return
        clearTimeout(reset)
        if (query) clearQuery()
        row.focus({preventScroll:true})
      })
      shadow.addEventListener('keydown',e=>{
        e.stopPropagation()
        if (e.isComposing || updating) return
        const key=e.key
        const active=shadow.activeElement
        const index=buttons.indexOf(active)
        const down=key==='ArrowDown' || (e.ctrlKey && key==='n')
        const up=key==='ArrowUp' || (e.ctrlKey && key==='p')
        if (key==='Escape' || key==='Tab') finish()
        else if (up || down || key==='Home' || key==='End') {
          clearQuery()
          const step=e.altKey?Math.max(1,Math.floor(list.clientHeight/(buttons[0].offsetHeight||40))):1
          let next=index<0?0:index+(down?step:-step)
          // Repeated keydowns use the same wrap as taps. Page jumps still clamp.
          if (index>=0 && (up || down) && !e.altKey && !e.metaKey)
            next=(next+buttons.length)%buttons.length
          if (key==='Home' || (up && e.metaKey)) next=0
          if (key==='End' || (down && e.metaKey)) next=buttons.length-1
          focus(buttons[Math.max(0,Math.min(buttons.length-1,next))])
        } else if (e.metaKey || e.ctrlKey) return
        else if (key==='Enter' || (key===' ' && !query)) {
          if (!e.repeat && index>=0)
            active.dispatchEvent(new MouseEvent('click',{altKey:e.altKey && active!==allBookmarks,bubbles:true}))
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
      readFolders(initial)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const y=panel.style.transformOrigin.startsWith('bottom')?3:-3
        panel.animate([
          {opacity:0,transform:'translateY('+y+'px) scale(.965)'},
          {opacity:1,transform:'none'}
        ],{duration:145,easing:'cubic-bezier(.2,.65,.3,1)'})
      }
      window.addEventListener('click',outside,true)
      window.addEventListener('resize',position)
      window.addEventListener('scroll',onScroll,true)
      function onScroll(e) {
        if (!updating && (e.target===document || e.target===window)) finish()
      }
    })
  }
})()
