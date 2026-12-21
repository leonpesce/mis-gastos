# mis-gastos

Página personal con mis ingresos y gastos. Los datos están cifrados: solo se pueden ver con la contraseña.

- `index.html`: la página.
- `configurar.html`: crea la contraseña (se usa una sola vez).
- `llave.json`: el candado (llave pública y llave privada cifrada con la contraseña).
- `datos.json`: los movimientos, cifrados.
- `actualizar.mjs`: cifra los movimientos de la planilla y actualiza `datos.json`. Solo usa la llave pública.
