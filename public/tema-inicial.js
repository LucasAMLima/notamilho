// Aplica o tema antes da primeira pintura (evita piscar claro no modo escuro).
try { var t = localStorage.getItem('notamilho:tema'); if (t === 'escuro' || (t !== 'claro' && matchMedia('(prefers-color-scheme: dark)').matches)) { document.documentElement.classList.add('dark'); document.documentElement.style.colorScheme = 'dark' } } catch (e) {}
