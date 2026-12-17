+++
title = "Resultado de tu aporte"
description = "Página que confirma el resultado de un aporte al blog."
slug = "gracias"
type = "page"
layout = "wompi-result"
url = "/gracias/"
+++

La página se genera con `layouts/_default/wompi-result.html`, que no imprime
este contenido: dibuja los desenlaces posibles del aporte y deja que el
script de `layouts/partials/wompi-result-script.html` muestre el que
corresponda. El cuerpo de este archivo queda vacío a propósito, para que no
haya dos textos que contar la misma historia.
