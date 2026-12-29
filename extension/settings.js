const toggle = document.querySelector('input')
const hint = document.querySelector('small')
const help = hint.textContent

function showHint(message) {
  hint.textContent = message || help
  hint.hidden = !message && !toggle.checked
}

chrome.storage.local.get({views:false}).then(({views}) => {
  toggle.checked = views
  toggle.disabled = false
  showHint()
}).catch(() => showHint('Reopen settings to try again.'))

toggle.onchange = async () => {
  toggle.disabled = true
  try {
    await chrome.storage.local.set({views:toggle.checked})
    showHint()
  } catch {
    toggle.checked = !toggle.checked
    showHint('Setting unchanged. Try again.')
  } finally {
    toggle.disabled = false
  }
}
