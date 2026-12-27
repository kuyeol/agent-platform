export const mermaidScript = `
import mermaid from 'mermaid'

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'strict',
})

const renderDiagrams = async () => {
  const diagrams = []

  for (const code of document.querySelectorAll('code.language-mermaid')) {
    const wrapper = code.closest('figure') ?? code.closest('pre')
    if (!wrapper) continue

    const diagram = document.createElement('pre')
    diagram.className = 'mermaid'
    diagram.textContent = code.textContent ?? ''
    wrapper.replaceWith(diagram)
    diagrams.push(diagram)
  }

  if (diagrams.length) await mermaid.run({ nodes: diagrams })
}

renderDiagrams().catch(() => {
  for (const diagram of document.querySelectorAll('pre.mermaid')) {
    diagram.dataset.renderError = 'true'
  }
})
`