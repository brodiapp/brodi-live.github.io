# Prueba de extremo a extremo

Simula una carrera completa con cuatro personas en un Chrome real:

1. La corredora A empieza junto a la salida de Valencia con GPS simulado (cajón → cruza la salida → avanza).
2. B la sigue con su código; C mira desde ordenador; D pide amistad y A le acepta.
3. A termina: se comprueba que el GPS se apaga y no se envía nada más.
4. A corre tres vueltas a una pista de 400 m en modo libre: se comprueban las vueltas y que D las ve.

```bash
pip install playwright pillow
npm start                      # en otra terminal
python3 tests/e2e/flow.py      # capturas en /tmp/brodi-shots
```

Variables: `BRODI_URL`, `BRODI_SHOTS`, `CHROME`.
