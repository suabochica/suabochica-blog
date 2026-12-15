+++
title = "Prueba del panel de aportes con Wompi"
date = 2026-12-11T00:00:00-05:00
author = "Sergio Benítez"
description = "Post piloto donde se prueba el panel de aportes con Wompi al final del artículo."
tags = [
    "labs",
    "misc",
]
+++

Este post es el piloto del panel de aportes. Sirve para probar el
comportamiento del panel al final del artículo antes de activarlo en todas las
publicaciones.

El panel es el mismo que aparecerá en el resto de los posts: los montos
sugeridos salen de la configuración del sitio, y la acción de pago pide una
firma al backend. En esta etapa todavía no existe el backend, así que el
intento de pago falla y el panel lo dice con un mensaje claro, sin afirmar que
el pago quedó confirmado.

## Qué se puede probar aquí

- Que los tres montos sugeridos aparecen y que se pueden elegir con el
  teclado.
- Que la acción de pago falla de forma limpia cuando no hay monto elegido.
- Que el mensaje de error se anuncia sin robar el foco.
- Que la página no expone ninguna credencial de Wompi salvo la public key.
- Que sin JavaScript el panel sigue mostrando los montos y no deja controles
  muertos.
- Que los dos consentimientos aparecen con su etiqueta y su enlace al
  documento de Wompi, y que el enlace abre en una pestaña nueva.
- Que la acción de pago está deshabilitada hasta marcar los dos
  consentimientos, y que el texto del panel dice cuál falta.
- Que desmarcar uno de los consentimientos vuelve a deshabilitar la acción.

## Qué no se puede probar todavía

- El pago real: no hay backend que firme la transacción (eso llega más
  adelante).
- El checkout de Wompi: el widget no se carga hasta que exista una firma
  válida que darle.
- La prueba real del consentimiento ante Wompi: los tokens de aceptación los
  pide el backend en cada transacción, y ese backend todavía no existe.

## Cómo habilitarlo en local

El panel solo aparece cuando hay una public key configurada:

```sh
export HUGO_PARAMS_WOMPI_ENVIRONMENT=sandbox
export HUGO_PARAMS_WOMPI_PUBLICKEY=<tu public key de sandbox>
hugo server
```

Sin esas variables el build funciona igual y el sitio se publica sin panel de
aportes.
