// Aplica el modo claro u oscuro antes de dibujar la app, para que no parpadee.
// Va en un archivo aparte porque la política de seguridad no permite código dentro del HTML.
// La misma regla está en src/lib/tema.ts.
;(function () {
  var elegido = null
  try {
    elegido = localStorage.getItem('apariencia')
  } catch {
    // Sin acceso al almacenamiento queda el modo claro.
  }
  var oscuro = elegido === 'oscuro' || (elegido === 'celular' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro'
})()
