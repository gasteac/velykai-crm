# Velyk CRM · Soporte multi-tenant

Capa de atención al cliente de Velyk CRM: clientes, órdenes, tickets y conversaciones de cada comercio, un agente con Amazon Bedrock para el chat de cada sitio y un servidor MCP para operadores y agentes internos. Sigue el mismo patrón barato del chat de Arandú: Lambda + Bedrock Converse con Amazon Nova 2 Lite, sin servidores encendidos. Solo se pagan los tokens, las invocaciones y las lecturas y escrituras de DynamoDB.

```
Sitio del cliente (widget)                 Operador / Claude / otros agentes
        │ POST /v1/tenants/{id}/chat                │ MCP (stdio, credenciales IAM)
        ▼                                           ▼
 API Gateway HTTP ─► Lambda velyk-crm-agente    src/mcp.mjs
                      │  Bedrock Converse           │
                      │  + herramientas             │
                      └──────────► src/core.mjs ◄───┘
                                       │
                               DynamoDB velyk-crm-soporte
                               (toda clave empieza con T#<tenant>)
```

## Seguridad y aislamiento

- El tenant sale de la ruta y tiene que coincidir con un origen permitido en su configuración. El modelo nunca elige el tenant.
- Todas las claves de DynamoDB empiezan con `T#<tenantId>`. La misma orden `AR-1001` en dos tenants son dos registros distintos, y la prueba lo verifica.
- En el chat público, cada herramienta vuelve a verificar que el correo y el número de orden pertenezcan al mismo cliente. Un visitante no puede consultar las compras de otra persona solo con su correo.
- La política de devoluciones se evalúa en código (`src/rules.mjs`), no en el modelo. Una devolución que cumple queda `pendiente` hasta que la aprueba una persona.
- Cupo diario por tenant y por hora por red del visitante, además del límite de API Gateway.
- El servidor MCP usa las credenciales de AWS de quien lo ejecuta. `VELYK_TENANTS` limita los tenants que puede tocar.

## Datos

| Registro | Clave | Índice gsi1 |
| --- | --- | --- |
| Configuración del tenant | `T#t` / `CONFIG` | |
| Cliente | `T#t` / `CUST#id` y `EMAIL#correo` | |
| Orden | `T#t` / `ORDER#id` | `T#t#CUST#id` / `ORDER#fecha` |
| Ticket | `T#t` / `TICKET#id` | `T#t#CUST#id` / `TICKET#fecha` |
| Conversación | `T#t` / `CONV#id` (vence en 90 días) | `T#t#CUST#id` / `CONV#fecha` |

## Comandos

```powershell
npm install
npm test                      # reglas de negocio, sin AWS
node scripts/deploy.mjs       # CloudFormation + código del agente (sesión SSO activa)
node scripts/seed.mjs         # tenants de demostración: arandu-pinturas y demo-tienda
node scripts/chat.mjs <ChatEndpoint> arandu-pinturas https://main.d174upz5869t4p.amplifyapp.com
```

## Conectar el MCP a Claude

```json
{
  "mcpServers": {
    "velyk-crm": {
      "command": "node",
      "args": ["D:/velykai/velyk-crm/soporte/src/mcp.mjs"],
      "env": { "AWS_REGION": "us-east-1", "AWS_PROFILE": "default", "VELYK_TENANTS": "arandu-pinturas" }
    }
  }
}
```

Herramientas: `get_customer_context`, `check_order_status`, `verify_return_eligibility`, `create_ticket`, `update_ticket` y `list_tickets`.

## Widget

```js
const res = await fetch('<ChatEndpoint con el tenant>', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ message, conversationId }),
});
const { reply, conversationId } = await res.json();
```
