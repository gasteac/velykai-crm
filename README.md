# Velyk CRM

MVP de uso individual para gestionar contactos y oportunidades y consultar a tres asistentes con los datos del CRM. La interfaz, el servidor, SQLite y el modelo de lenguaje funcionan en la misma computadora. Las cifras iniciales corresponden a 12 contactos y 18 negocios ficticios.

## Abrir el CRM

Con Node.js 22.13 o posterior y Ollama instalados, descargá el modelo una vez y ejecutá estos comandos desde la carpeta del proyecto.

```powershell
ollama pull qwen2.5:1.5b
npm start
```

Abrí [Velyk CRM](http://127.0.0.1:4178). Ollama debe estar en ejecución para las consultas generativas. El proyecto usa módulos nativos de Node y se puede iniciar directamente, sin instalar paquetes de npm.

## Recorrido de prueba

1. Abrí **Contactos**, creá una ficha y guardá su empresa, correo y notas.
2. Creá una **Nueva oportunidad**, elegí ese contacto y asignale un importe en USD.
3. En **Oportunidades**, buscá por empresa, abrí el negocio y cambialo a **Ganada**. En **Resumen**, el importe pasa del pipeline abierto a ventas ganadas.
4. Desde **Equipo de IA**, abrí **Atlas** para priorizar un negocio, **Luma** para preparar un correo o **Nexo** para consultar la distribución del pipeline. Cada agente conserva su conversación.

El gráfico agrupa por mes de creación y usa el importe y la etapa actuales. La serie ganada refleja las oportunidades que hoy están ganadas. Nexo calcula la tasa de cierre sobre negocios ganados y perdidos y devuelve los valores de los informes básicos directamente desde los registros. Los textos generados por el modelo son borradores para revisar. Los agentes tienen acceso de lectura y el envío de mensajes comerciales es manual.

## Datos y configuración

SQLite guarda los contactos, las oportunidades y el historial en `data/crm.sqlite`. Los ejemplos se cargan únicamente al crear la base. El servidor escucha en la interfaz local de la computadora. Este MVP está pensado para una persona y carece de cuentas y permisos multiusuario.

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto del servidor. Valor inicial 4178. |
| `CRM_DATA_DIR` | Carpeta para la base de datos. |
| `OLLAMA_MODEL` | Modelo de chat instalado en Ollama. Valor inicial `qwen2.5:1.5b`. |

## Verificaciones

`npm test` usa una base temporal para comprobar altas, ediciones, indicadores, informes y persistencia después de reiniciar.

Para incluir respuestas reales de los tres agentes, iniciá Ollama y ejecutá en PowerShell:

```powershell
$env:CRM_TEST_AI = '1'
npm test
```

Con el CRM abierto, `node tests/browser-check.mjs` verifica el panel en cuatro anchos con Chrome y guarda capturas en una carpeta temporal. Se puede indicar el ejecutable con `CHROME_PATH` y la dirección del CRM con `CRM_TEST_URL`.

## Soporte multi-tenant en AWS

La carpeta [soporte](soporte/README.md) suma la atención al cliente de cada comercio: datos por tenant en DynamoDB, un agente con Amazon Bedrock para el chat de cada sitio y un servidor MCP para operadores. Es independiente del CRM local y tiene sus propias dependencias.
