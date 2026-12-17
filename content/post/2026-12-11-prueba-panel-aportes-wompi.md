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
firma al backend. El checkout se abre con una referencia única que conserva
el slug del post para atribuir el aporte. Al terminar el checkout, el lector
aterriza en la página de resultado, que le dice si su pago se aprobó, si no
se completó, o si todavía no se puede confirmar.

## Qué se puede probar aquí

- Que los tres montos sugeridos aparecen y que se pueden elegir con el
  teclado.
- Que sin elegir un monto, el flujo no puede iniciar.
- Que el mensaje de error se anuncia sin robar el foco.
- Que la página no expone ninguna credencial de Wompi salvo la public key.
- Que sin JavaScript el panel sigue mostrando los montos y no deja controles
  muertos.
- Que los dos consentimientos aparecen con su etiqueta y su enlace al
  documento de Wompi, y que el enlace abre en una pestaña nueva.
- Que la acción de pago está deshabilitada hasta marcar los dos
  consentimientos, y que el texto del panel dice cuál falta.
- Que desmarcar uno de los consentimientos vuelve a deshabilitar la acción.
- Que al terminar el checkout el lector llega a la página de resultado con su
  identificador de transacción, y que allí se le dice qué pasó con el pago
  sin afirmar nunca que se aprobó algo que no se aprobó.

## Qué no se puede probar todavía

- La confirmación del pago vista desde las notificaciones de Wompi; el
  webhook llega en la historia #5 y la entrega live en sandbox sigue
  pendiente.
- La prueba de extremo a extremo con credenciales de sandbox, pendiente de la
  historia #7.
- La validez jurídica del consentimiento, que se revisará con la política de
  privacidad de la historia #10.

## Cómo habilitarlo en local

El panel solo aparece cuando hay una public key configurada:

```sh
export HUGO_PARAMS_WOMPI_ENVIRONMENT=sandbox
export HUGO_PARAMS_WOMPI_PUBLICKEY=<tu public key de sandbox>
hugo server
```

Sin esas variables el build funciona igual y el sitio se publica sin panel de
aportes.
