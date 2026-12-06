# PLANTILLA — PROGRESO-SESION.md

> Plantilla para el protocolo «Continuidad de sesión de un agente» del
> `AGENTS.md` raíz (§555): copiar este archivo a la RAÍZ como
> `PROGRESO-SESION.md`, llenarlo al empezar un trabajo multi-paso y
> actualizarlo a cada paso. El archivo en la raíz NO se versiona (está en
> `.gitignore`) — es memoria de trabajo vivo; la memoria permanente es la
> fila de `docs/CAMBIOS.md`. Al cerrar la sesión: se borra o se rota a
> `docs/historial/`.

```markdown
# PROGRESO-SESION — <fecha> · <objetivo en 1 línea>

## Objetivo
<qué se va a lograr y cómo se sabe que terminó (criterio de cierre)>

## Estado (checkbox EN DISCO — actualizar a cada paso cerrado)
- [ ] paso 1 — <qué falta>
- [x] paso 2 — commit <hash corto>
- [ ] paso 3 — <bloqueado por X / siguiente acción>

## Rutas tocadas
<lista de archivos, para grep rápido de la próxima sesión>

## Cómo reanudar
1. `bun install` y <comandos de verificación de la fase en curso>
2. Continuar en «paso N»: lo que falta es <X> — decisión ya tomada: <Y>

## Verificación final (deben quedar en verde antes de cerrar)
<los comandos exactos del gate: tests de los workspaces tocados, typecheck,
lint, guardas>

## Decisiones y trampas de esta sesión
<lo que la próxima sesión no debe re-descubrir — se lleva a CAMBIOS/lessons
al cerrar>
```
