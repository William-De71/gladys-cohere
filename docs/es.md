# Cohere

## Presentación

Esta integración hace funcionar el asistente de Gladys con **Cohere**, una empresa canadiense de IA cuyos modelos **Command** están hechos para usar herramientas y para muchos idiomas (48 en Command A+, entre ellos todas las lenguas oficiales de la Unión Europea). Una vez elegida en **Ajustes → Inteligencia artificial**, todas las solicitudes de IA de Gladys van a Cohere: el chat y los dispositivos que controla, las escenas que crea, la acción de escena «preguntar a la IA» y el resumen semanal. Funciona con la **clave de prueba gratuita** que Cohere entrega al registrarse, con o sin cuenta Gladys Plus.

También añade una acción de escena que **traduce un texto** a uno de 23 idiomas con Command A Translate, tres desencadenadores de escena (el asistente falla, el asistente vuelve a responder, las llamadas de prueba del mes se agotan) y un widget del panel con las **llamadas del mes**, las solicitudes y los tokens.

Sin relación con Cohere. Aún no probada con una clave real de Cohere: sus comentarios son bienvenidos.

## Requisitos

- Gladys Assistant 5.3.0 o posterior.
- Una cuenta de Cohere: regístrese en [dashboard.cohere.com](https://dashboard.cohere.com/welcome/register); se crea al momento una clave de prueba, en [dashboard.cohere.com/api-keys](https://dashboard.cohere.com/api-keys).
- **Clave de prueba** (gratuita): 1000 llamadas al mes y 20 llamadas por minuto y modelo. Cohere la reserva a un uso no comercial, como es el de un hogar. Un mensaje del chat usa al menos dos llamadas (enrutador y luego chat) y una más por cada ronda de llamadas a herramientas: cuente con unas decenas de mensajes al día.
- **Clave de producción** (pago por uso, tarjeta necesaria): sin límite mensual. Los modelos más recientes, como Command A+, mantienen los límites de una clave de prueba con una clave de producción hasta que el equipo comercial de Cohere los aumente (documentación: rate limits).
- Lo que sale de su hogar: cada mensaje del chat, el historial, las herramientas que ofrece Gladys y sus resultados (el estado de los dispositivos que consulta el asistente) y las imágenes del chat van a Cohere por HTTPS. Cohere guarda las solicitudes y las respuestas 30 días; desactive el uso de sus datos para el entrenamiento en **Settings → Data Controls** del panel de Cohere. Las respuestas controlan sus dispositivos y crean escenas.

## Configuración

| Campo o botón                             | Valor por defecto | Significado                                                                                       |
| ----------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------- |
| Clave de API de Cohere                    | —                 | Obligatoria. Nunca se vuelve a mostrar ni se registra                                             |
| Tipo de clave                             | Prueba            | Prueba: el widget cuenta las 1000 llamadas del mes y un desencadenador avisa al 90 %              |
| Modelo del chat                           | Command A+        | Responde al chat, crea las escenas, redacta el resumen semanal                                    |
| Modelo del enrutador                      | Command R7B       | Clasifica cada mensaje antes de la respuesta y debe responder en menos de 20 segundos             |
| Identificador del otro modelo             | —                 | Solo para «Otro modelo»: el identificador exacto de la documentación de Cohere (con herramientas) |
| Razonamiento del modelo del chat          | Desactivado       | Solo Command A+ y Command A Reasoning: razonamiento corto, medio o ilimitado                      |
| Longitud máxima de una respuesta (tokens) | 4096              | Sin el razonamiento, que tiene su propio espacio; limitada por el modelo                          |
| Probar la conexión                        | —                 | Una respuesta de una palabra de cada modelo con su tiempo (cada prueba es una llamada del mes)    |

El estado de la pantalla de configuración indica si Cohere acepta la clave y lista los dos modelos, sin generar nada, y avisa cuando un modelo está obsoleto.

## Uso

1. Integraciones → **Cohere** → Configuración: pegue la clave de API, conserve los modelos por defecto y pulse **Probar la conexión**.
2. Ajustes → **Inteligencia artificial**: elija **Cohere**.
3. Hable con Gladys en el chat: «enciende el salón», «¿qué temperatura hace en el dormitorio?», «crea una escena que cierre las persianas al atardecer».

### Elegir los modelos

- **Command A+** (por defecto para el chat): el modelo más reciente de Cohere (mayo de 2026), el mejor con herramientas, lee las imágenes del chat y puede razonar antes de responder; 128K tokens de contexto.
- **Command A**: el anterior modelo insignia, 256K tokens de contexto, sin imágenes ni razonamiento.
- **Command A Reasoning**: razona antes de responder (escenas con muchas condiciones), sin imágenes.
- **Command R**: más antiguo y más barato con una clave de producción.
- **Command R7B** (por defecto para el enrutador): el más pequeño y rápido, ideal para el enrutador.
- **Otro modelo**: cualquier identificador de modelo de chat de [docs.cohere.com/v2/docs/models](https://docs.cohere.com/v2/docs/models) que admita herramientas (no Command A Vision, que no tiene herramientas).

Los modelos de razonamiento de Cohere razonan por defecto: con «Desactivado», la integración desactiva el razonamiento, lo que conviene a la voz. El enrutador nunca razona.

### Widget del panel

El widget **Consumo Cohere** muestra las llamadas del mes (de 1000 con una clave de prueba; verde, naranja a partir del 90 %, rojo cuando se agotan), las solicitudes, los tokens y los errores del día, los tokens del mes, los tokens por día durante 30 días, si Cohere responde, los modelos, la última solicitud y el último error. Las llamadas hechas fuera de Gladys con la misma clave no se cuentan: el panel de Cohere sigue siendo la referencia.

![El widget de consumo: llamadas del mes de 1000, solicitudes y tokens del día, tokens del mes, errores, tokens por día, modelos, última solicitud y último error (ilustración generada, no es una captura de pantalla)](https://raw.githubusercontent.com/William-De71/gladys-cohere/main/docs/assets/widgets.es.png)

### Escenas

- **Acción «Cohere: traducir un texto»**: Command A Translate traduce un texto (se admiten variables de escena, 20 000 caracteres como máximo) a uno de 23 idiomas. Salida: la traducción. Cada traducción es una llamada del mes.
- **Desencadenador «Cohere: el asistente falla»**: una vez por fallo (clave rechazada, facturación, llamadas del mes agotadas, límite por minuto, modelo no disponible, API inaccesible, demasiado lento, error de Cohere), con el tipo, el mensaje, la solicitud y el modelo.
- **Desencadenador «Cohere: el asistente vuelve a responder»**: la primera respuesta tras un fallo, con los minutos de fallo.
- **Desencadenador «Cohere: llamadas de prueba casi agotadas»**: una vez al mes, cuando una clave de prueba llega a 900 de sus 1000 llamadas (recuento de Gladys), con las llamadas usadas y las restantes.

Ejemplos: cuando las llamadas de prueba se estén agotando, enviar un mensaje de Telegram al administrador; cuando llegue un invitado, traducir el mensaje de bienvenida a su idioma y decirlo por el altavoz de la entrada; cuando el asistente falle porque se agotaron las llamadas del mes, enviar una notificación.

## Solución de problemas

- **«Cohere ha rechazado la clave de API»**: vuelva a copiar la clave desde dashboard.cohere.com/api-keys; una clave eliminada o caducada da el mismo mensaje.
- **«Se han agotado las 1000 llamadas del mes de la clave de prueba»**: espere al mes siguiente, o cree una clave de producción y ponga «Tipo de clave» en Producción.
- **«Se ha alcanzado el límite de Cohere»**: 20 llamadas por minuto y modelo con una clave de prueba; espere un minuto. Un chat con muchas llamadas a herramientas puede alcanzarlo.
- **«Cohere pide un método de pago»**: añada o actualice el método de pago en Billing del panel de Cohere, o aumente el límite de facturación de la clave.
- **«… no es un modelo de chat de esta clave de Cohere»**: el identificador es erróneo o el modelo se ha retirado: elija otro.
- **«cannot read images»**: elija Command A+ como modelo del chat.
- **«The answer was cut at max_tokens»**: aumente la longitud máxima de una respuesta.
- Registros: Ajustes → Sistema, los registros de la integración. No comparta nunca su clave de API.
