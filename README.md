# bogotown-modmenu

Menú MOD para [bogo.town](https://bogo.town) que se inyecta desde la consola del navegador. No modifica el juego ni el servidor: usa los mismos módulos de la página.

## Uso

1. Entra a `https://bogo.town` y espera a que cargue el juego.
2. Abre la consola del navegador (`F12` → Console).
3. Pega este comando y pulsa Enter:

```js
fetch('https://raw.githubusercontent.com/CesarM8761/bogotown-modmenu/main/bogoMod.js').then(r=>r.text()).then(t=>(0,eval)(t))
```

También puedes copiar todo el contenido de `comando.txt` y pegarlo directamente en la consola.

4. Aparece el botón **MOD** arriba. `F2` o `` ` `` abre/cierra el menú. Arrastra la cabecera para mover la ventana.

## Qué incluye

- **Personaje:** modelos del juego, **Shrek** y **Abelardo** con las animaciones del juego y sincronización en salas con otros usuarios del mod.
- **Personajes por GLB:** cualquier `.glb` subido a la raíz del repo aparece automáticamente en la lista. Se adaptan al rig de 17 huesos del juego los GLB con rig Mixamo (`mixamorig:Hips`, etc.) o ValveBiped; también acepta GLB ya adaptados al rig del juego. El nombre del archivo define el nombre visible.
- **Armas:** dar todas las armas, munición, chaleco, dinero y munición infinita; equipar desde el menú.
- **Vehículos:** selector con todos los carros, motos y bicicletas del catálogo; carros con color y placa, y preview 3D para todos.
- **Previews 3D** de personaje, vehículos y armas (canvas WebGL propio del menú).
- **Tema verde retro/matrix** y botones a YouTube, Kick y TikTok.

## Multijugador

- Las armas, disparos y daño funcionan en las salas normales.
- Los demás ven tu modelo de Shrek **si también tienen el mod cargado antes de entrar a la sala** (o salen y vuelven a entrar).
- Un carro spawneado vacío solo existe en tu pantalla; cuando te subes y lo manejas, los demás lo ven.
- Quien no use el mod te verá con el modelo normal.

## Archivos

- `bogoMod.js`: código fuente del mod.
- `bogoMod.min.js` / `comando.txt`: versión minificada de una línea para pegar en consola.
- `shrek_rig.glb`: modelo de Shrek (el mod lo adapta en el navegador al rig de 17 huesos del juego).
- `abelardo.glb`: modelo de Abelardo ya adaptado al rig y animaciones del juego.

Créditos del modelo original de Shrek: *Shrek Rig* de Neatcity (Sketchfab, CC BY 4.0).
