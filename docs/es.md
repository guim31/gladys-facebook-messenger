# Facebook Messenger

Envíe mensajes de Messenger desde Gladys, en nombre de **su página de
Facebook**, con la Send API oficial de Meta. Una escena envía un texto y/o una
imagen a una persona, y Gladys también puede enviarle así sus propios mensajes
(los mensajes de sus escenas, sus respuestas, sus mensajes del sistema, las
imágenes de cámara).

> **Desarrollada sin el hardware: se agradecen sus comentarios.** Esta
> integración se probó contra los servidores reales de Meta (token no válido,
> respuesta registrada) pero sin una página de Facebook real: el envío correcto
> se probó contra una Graph API simulada según la documentación de la
> Messenger Platform. Si algo no funciona como se describe, indíquelo en el
> [foro de Gladys](https://community.gladysassistant.com) o en las
> [issues](https://github.com/guim31/gladys-facebook-messenger/issues).

## Lo que necesita

- Gladys Assistant 5.2.0 o posterior, con acceso a Internet.
- Una **página de Facebook** que usted administre (una página, no su perfil
  personal: los bots de Messenger hablan en nombre de una página).
- Una **aplicación de Meta** con el producto **Messenger**: en
  [developers.facebook.com/apps](https://developers.facebook.com/apps/),
  **Crear aplicación**, tipo **Negocios** (Business), y luego añada
  **Messenger**. En **Messenger → Configuración de la API de Messenger →
  Generar tokens de acceso**, conecte su página y genere su **token de acceso
  de página** (lleva el permiso `pages_messaging`).
- Mientras la aplicación esté en **modo desarrollo**, Messenger solo entrega
  los mensajes a las personas que tienen un rol en la aplicación: añada a los
  miembros de su hogar como **Evaluadores** (**Roles de la app → Roles**). Para
  ello no hace falta la revisión de la aplicación (App Review).
- Cada persona debe **escribir una vez a la página** (busque la página en
  Messenger): Messenger le da entonces un **PSID**, el número que la identifica
  para esta página.

## Instalación

Instale la integración desde **Integraciones → Instalar desde GitHub** con la
dirección `https://github.com/guim31/gladys-facebook-messenger` y luego rellene
su configuración:

| Campo                     | Qué introducir                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Token de acceso de página | El token de la página generado arriba (no su token de usuario).                                               |
| ID de la página           | Opcional. Vacío: la página del token. Relleno: la integración comprueba que el token pertenece a esta página. |
| Destinatarios             | Nombres cortos para los PSID: `Alice = 1234567890123456; Bob = 6543210987654321`. 20 como máximo.             |
| Límite diario             | El máximo de mensajes enviados en 24 horas (100 por defecto): protege la página de una escena en bucle.       |
| Idioma                    | Idioma de los errores que reciben los desencadenantes.                                                        |

En cuanto se guarda la configuración, la integración pregunta a Meta en nombre
de quién habla el token: el estado de la integración se pone en rojo con el
motivo si Meta lo rechaza, y el widget muestra el nombre de la página cuando
lo acepta.

### Encontrar los PSID

Pulse **Comprobar el token y listar las conversaciones**: la integración
comprueba el token y luego muestra las últimas personas que escribieron a la
página con su PSID (`Alice Martin = 1234567890123456`) y, para cada
destinatario de la lista, si escribió en las últimas 24 horas. Nadie recibe un
mensaje, no se cuenta nada. Copie los PSID en el campo **Destinatarios**.

## Lo que envía Gladys

- **Sus mensajes de Gladys** (los mensajes de sus escenas, las respuestas de
  Gladys, sus mensajes del sistema): solo si rellena **Mi destinatario** en su
  perfil de Gladys, en el bloque Messenger de «Mi cuenta»: un nombre de la
  lista de destinatarios o su PSID. El Markdown se convierte en texto simple;
  un texto de más de 2000 caracteres (el límite de Messenger) se corta con
  «…». Una imagen de cámara sigue como foto, justo después del texto.
- **Los mensajes de la acción de escena.**

### La regla de las 24 horas de Meta

Messenger no es un canal de notificaciones libre: una página solo puede
escribir a una persona **en las 24 horas siguientes al último mensaje de esa
persona a la página**. Fuera de esa ventana, Meta rechaza el mensaje (error
10, subcódigo 2018278), y la integración lo indica: «Alice no ha escrito a la
página en 24 h». Escribir cualquier cosa a la página (basta un «hola») abre
una nueva ventana de 24 horas.

Fuera de la ventana, Meta solo acepta mensajes con una **etiqueta de
mensaje**, y solo para el uso de esa etiqueta: actualización de un evento
confirmado, actualización de cuenta, actualización de compra. La acción de
escena ofrece estas tres etiquetas; una alerta del hogar no corresponde a
ninguna, y un abuso puede hacer que Meta restrinja la página. Los mensajes de
Gladys nunca llevan etiqueta.

## Panel

El widget **Facebook Messenger** muestra si Meta acepta el token (el nombre de
la página, o qué ajuste falta), los mensajes enviados en las últimas 24 horas
frente al límite diario, la hora del último, el último fallo (se nombra a la
persona: «Fuera de 24 h: Alice») y un botón **Comprobar** que lanza la
comprobación anterior. La fila del fallo y el botón pueden ocultarse cada uno
en los ajustes del widget.

## Escenas

### Desencadenantes

- **Mensaje de Messenger no enviado**: no se ha podido enviar un mensaje de
  una escena o de Gladys. Filtros: el motivo (configuración incompleta, token
  de página rechazado, fuera de la ventana de 24 horas, destinatario
  rechazado, mensaje rechazado, límite diario alcanzado, demasiados mensajes
  para Meta, Meta no disponible, sin respuesta de Meta) y quién lo envió.
  Variables: `reason`, `origin`, `recipient`, `error`. Como máximo una vez por
  motivo cada 15 minutos, para que una escena que responde no entre en bucle.
- **Límite diario de Messenger alcanzado**: los mensajes de las últimas
  24 horas han alcanzado el límite de la configuración. Una vez, hasta que el
  número baje. Variable: `limit`.

### Acciones

**Enviar un mensaje de Messenger**: el destinatario (un nombre de la lista o
un PSID), el texto (2000 caracteres como máximo), una imagen (la dirección
pública de una imagen JPEG, PNG o GIF: Meta la descarga desde sus propios
servidores, así que una dirección de su red local no funciona) y una etiqueta
de mensaje opcional (vea la regla de las 24 horas). Se admiten las variables
de la escena. Un fallo aparece en rojo con el motivo; solo falla esta acción,
el resto de la escena continúa.

### Ideas de escenas

- Cuando suene el timbre, enviar «Alguien en la puerta» con la imagen de la
  captura de cámara publicada en su servidor.
- Con **Mensaje de Messenger no enviado** y el motivo «fuera de la ventana de
  24 horas», enviar la misma alerta por otro canal (SMS, push).
- Cada mañana, escribir «hola» a la página desde Messenger: las alertas del
  día pueden llegarle.

## Solución de problemas

- **«Meta rechaza el token de página»**: el token se revocó (contraseña
  cambiada, aplicación retirada de la página, rol en la página perdido). Genere
  uno nuevo en la configuración de Messenger de la aplicación.
- **«Este token es de usuario»**: pegue el token de la página, generado en
  **Messenger → Configuración de la API de Messenger**, no el del explorador de
  la Graph API para su perfil.
- **«Al token le falta el permiso pages_messaging»**: genere el token desde la
  configuración de Messenger de la aplicación, que lo concede.
- **«… no ha escrito a la página en 24 h»**: vea la regla de las 24 horas
  arriba.
- **«La aplicación de Meta está en modo desarrollo»**: añada a esa persona como
  evaluadora de la aplicación (acepta la invitación en
  developers.facebook.com), o publique la aplicación tras la revisión de
  `pages_messaging`.
- **«Messenger no conoce a nadie con el PSID de …»**: un PSID pertenece a una
  sola página; cópielo de nuevo desde la comprobación de esta página.
- **«… no está disponible en Messenger ahora»**: la persona bloqueó la página o
  cerró su cuenta.
- **«Sin respuesta de Meta»**: la solicitud salió pero no volvió ninguna
  respuesta. Puede que el mensaje haya llegado: no se reenvía.

## Límites

- Los mensajes pasan por los servidores de Meta: se necesita Internet, y Meta
  los lee como cualquier mensaje de Messenger. No envíe secretos en ellos.
- Solo envío: la recepción (un webhook de Meta hacia Gladys) no se ofrece, así
  que Gladys no puede responder a lo que usted escribe a la página.
- La regla de las 24 horas de Meta (arriba). Meta también limita las llamadas
  de una página (unas 200 al día por cada persona a la que puede escribir) y
  rechaza las ráfagas: la integración indica entonces «Meta no acepta más
  mensajes por ahora».
- 2000 caracteres de texto por mensaje; la imagen de la acción de escena debe
  ser una dirección pública.
- Ningún dispositivo en Gladys: Gladys no da pantalla de Dispositivos a las
  integraciones de comunicación. Los mensajes de las últimas 24 horas, el
  último y el último fallo están en el widget.
- El antiguo módulo Messenger de Gladys 3 (de Souil59, 2018) ya no funciona;
  esta integración es nueva, escrita para la Send API actual.
- No afiliada a Meta. Facebook y Messenger son marcas de Meta Platforms, Inc.
