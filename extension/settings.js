const toggle = document.querySelector('input')
chrome.storage.local.get({views:false}).then(({views}) => {
  toggle.checked = views
  toggle.disabled = false
})
toggle.onchange = async () => {
  try {
    await chrome.storage.local.set({views:toggle.checked})
  } catch {
    toggle.checked = !toggle.checked
    document.querySelector('small').textContent = 'Could not save. Please try again.'
  }
}
