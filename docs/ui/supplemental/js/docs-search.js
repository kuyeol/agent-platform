(() => {
  const indexScript = document.getElementById('docs-search-index')
  const nav = document.querySelector('.nav-panel-menu .nav-menu')
  const index = window.DOCS_SEARCH_INDEX || []
  if (!indexScript || !nav || !index.length) return

  const search = document.createElement('div')
  search.className = 'docs-search'
  const input = document.createElement('input')
  input.type = 'search'
  input.placeholder = 'Search'
  input.setAttribute('aria-label', '문서 검색')
  input.setAttribute('autocomplete', 'off')
  const results = document.createElement('div')
  results.className = 'docs-search-results'
  results.setAttribute('role', 'listbox')
  search.append(input)

  const title = nav.querySelector('.title')
  if (title) title.insertAdjacentElement('afterend', search)
  else nav.prepend(search)
  search.insertAdjacentElement('afterend', results)

  const baseUrl = new URL(indexScript.dataset.baseUrl || '.', window.location.href)
  const closeResults = () => {
    results.classList.remove('is-visible')
    results.replaceChildren()
  }

  input.addEventListener('input', () => {
    const terms = input.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean)
    results.replaceChildren()
    if (!terms.length) {
      closeResults()
      return
    }

    const matches = index
      .filter((entry) => terms.every((term) => entry.text.includes(term)))
      .slice(0, 10)

    for (const entry of matches) {
      const link = document.createElement('a')
      link.className = 'docs-search-result'
      link.href = new URL(entry.href, baseUrl).href
      link.setAttribute('role', 'option')
      link.textContent = entry.title
      const context = document.createElement('small')
      context.textContent = entry.section
      link.append(context)
      results.append(link)
    }

    if (matches.length === 0) {
      const empty = document.createElement('span')
      empty.className = 'docs-search-result'
      empty.textContent = '검색 결과가 없습니다.'
      results.append(empty)
    }
    results.classList.add('is-visible')
  })

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      input.value = ''
      closeResults()
    } else if (event.key === 'Enter') {
      results.querySelector('a')?.click()
    }
  })

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      input.focus()
    }
  })
})()