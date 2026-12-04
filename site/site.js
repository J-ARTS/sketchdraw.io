// Points the hero button at the installer for the visitor's system. Without a match it keeps
// leading to the list of all three. Nothing is stored or sent.
const agent = navigator.userAgent
const os = /Android|iPhone|iPad/.test(agent) ? null
  : /Windows/.test(agent) ? 'windows'
    : /Mac OS X/.test(agent) ? 'mac'
      : /Linux/.test(agent) ? 'linux'
        : null

const entry = os && document.querySelector(`[data-os="${os}"]`)
const primary = document.querySelector('[data-primary-download]')
if (entry && primary) {
  const name = { windows: 'Windows', mac: 'macOS (Apple Silicon)', linux: 'Linux' }[os]
  entry.classList.add('current')
  primary.href = entry.querySelector('a').href
  primary.textContent = `Download for ${name}`
}
