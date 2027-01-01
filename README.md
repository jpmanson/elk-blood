# elk (Blood)

Port del [Eclipse Layout Kernel](https://eclipse.dev/elk/) 0.12.2 a [Blood](https://blood-lang.org) 0.0.28.
Lee y escribe el mismo JSON que `elkjs`.

## Estado

| Parte | Estado |
|---|---|
| Grafo, JSON, opciones, motor recursivo | hecho |
| `fixed`, `random`, `box`, `mrtree`, `radial`, `force`, `stress`, `rectpacking`, `disco`, `sporeOverlap`, `sporeCompaction` | hecho |
| `layered` (el algoritmo por defecto), grafos planos | hecho |
| `layered`: puertos, etiquetas de nodos, puertos y aristas, self loops | hecho |
| `layered`: grafos anidados, con puertos que conectan hacia dentro o con `INCLUDE_CHILDREN` | hecho |
| `layered`: todas las estrategias de ciclos (`cycleBreaking`) y de capas (`layering`), y `layerConstraint` | hecho |
| `layered`: todas las estrategias de posición (`nodePlacement`) y sus opciones, incluidos los nodos flexibles | hecho |
| `layered`: aristas `ORTHOGONAL`, `POLYLINE` y `SPLINES` (`edgeRouting`), con sus opciones | hecho |
| `layered`: `mergeEdges`, `feedbackEdges`, particiones (`partitioning`), `nodePromotion` y `highDegreeNodes` | hecho |
| `layered`: todas las estrategias de cruces (`crossingMinimization`), `greedySwitch` y `greedySwitchHierarchical`, y el orden de entrada (`considerModelOrder`) | hecho |
| `layered`: cortar en filas los grafos largos (`wrapping`), repartir capas (`layerUnzipping`) e hipernodos (`hypernode`) | hecho |
| `layered`: ids de capa y posición, y `interactiveLayout` | se aceptan sin efecto, igual que en `elkjs` |
| `layered`: comentarios (`commentBox`), alineación (`alignment`, `contentAlignment`), `directionCongruency`, puertos que cambian de lado, `portSortingStrategy` y espacios propios de un nodo (`spacing.individual`, `individualSpacings`, `spacing.baseValue`, `portsSurrounding`) | hecho |
| `layered`: compactación tras el trazado (`postCompaction`) y de componentes conexas (`compaction.connectedComponents`) | hecho |
| `layered`: self loops interiores (`insideSelfLoops.activate`, `insideSelfLoops.yo`) | hecho |
| `layered`: layout `topdown` (`topdownLayout`, `topdown.nodeType`, `hierarchicalNodeWidth`, `hierarchicalNodeAspectRatio`, `scaleCap`, `scaleFactor`) | hecho |

## Uso

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood build -o build/elk
./build/elk < grafo.json          # un grafo
./build/elk --lines < grafos.jsonl  # uno por línea
```

Desde Blood: `elk.layout_json(texto)`.

## Tests

```sh
blood test
cd tests/oracle && npm ci --ignore-scripts
node compare.js 5000 1    # cantidad y semilla; exige build/elk al día
```

`compare.js` genera grafos al azar, los calcula con `elkjs` 0.12.2 y con este port, y compara todos los campos.
Por defecto prueba `fixed`, `random` y `box` (`BOX=1` prueba solo `box`). Para `mrtree`, `radial`, `force`, `stress`, `rectpacking`, `disco` y `spore`:

```sh
GENERATOR=generate_mrtree.js node compare.js 1000 1       # COMPACTION=1, LABELS=1, NESTED=1, CYCLES=1
GENERATOR=generate_radial.js node compare.js 1000 1       # COMPACT=1, WEDGE=1, OPT=1, LABELS=1, NESTED=1
GENERATOR=generate_force.js node compare.js 1000 1        # STRESS=1, LABELS=1, BENDPOINTS=1, NESTED=1
GENERATOR=generate_rectpacking.js node compare.js 1000 1  # WS=1, INTERACTIVE=1, LABELS=1, NESTED=1
GENERATOR=generate_disco.js node compare.js 1000 1        # COMP_ALG=1, LABELS=1, NESTED=1
GENERATOR=generate_spore.js node compare.js 1000 1        # OVERLAP=1, UNDERLYING=1, LABELS=1, NESTED=1
```

Para `layered`:

```sh
GENERATOR=generate_layered.js SIZE=30 node compare.js 1000 1  # SIZE: máximo de nodos
GENERATOR=generate_layered.js DENSE=1 node compare.js 1000 1  # grafos densos, con segmentos divididos
```

Con `generate_layered.js`, `PORTS=1`, `LABELS=1`, `EDGE_LABELS=1` y `LOOPS=1` añaden puertos, etiquetas de nodos y
puertos, etiquetas de aristas y self loops. `NESTED=ports` anida grafos con puertos que conectan hacia dentro, y
`NESTED=tree` calcula varios niveles juntos con `INCLUDE_CHILDREN`. `STRATEGIES=1` elige otras estrategias para ciclos y
capas, y `STRATEGIES=order`, las que dependen del orden de los nodos o de sus posiciones. `STRATEGIES=place` elige otras formas de colocar los nodos dentro de su
capa. `ROUTING=polyline` y `ROUTING=splines` trazan así la mayoría de las aristas. `EXTRAS=1` añade `mergeEdges`,
`feedbackEdges`, particiones, `nodePromotion` y `highDegreeNodes`. `ORDERING=1` elige otras formas de reducir los cruces
y de seguir el orden de entrada. `SHAPING=1` corta grafos en filas, reparte capas y añade hipernodos.
`DETAILS=1` añade comentarios, alineaciones, rotación y espacios propios de los nodos. `COMPACTION=1` activa la
compactación tras el trazado y de componentes conexas. `INSIDE_LOOPS=1` traza self loops por dentro de su nodo y
`TOPDOWN=1` calcula grafos anidados desde la raíz hacia dentro. Las opciones se pueden combinar, salvo los
valores de una misma.

`node ci.js` ejecuta varios lotes a la vez con semillas fijas y falla si hay alguna diferencia. GitHub Actions lo hace en cada
push, junto con `blood check`, `blood lint` y `blood test` (`.github/workflows/ci.yml`).

`TOLERANCE=0` exige igualdad exacta; `REASONS=1` muestra los errores en que coinciden ambos.

## Diferencias deliberadas

- **`float`:** Java redondea algunas opciones a 32 bits y `elkjs` no. Este port sigue a `elkjs`, así que puede
  diferir de Java en torno a 1e-8.
- **`randomSeed: 0`:** ELK usa el reloj; aquí es una semilla más, para que el resultado se repita.
- **Sin portar aún:** `topdown.sizeApproximator` (que `elkjs` tampoco sabe leer desde JSON), ids de opciones antiguos
  (`de.cau.cs.kieler.*`) y las referencias entre secciones de una arista (se copian sin validar).
- **Fallos de `elkjs`:** en algunos grafos con etiquetas, self loops o niveles anidados con puertos al norte o al sur,
  `elkjs` se cae con un error interno y este port devuelve un layout. `compare.js` los cuenta en `onlyElkFails`.
- **Self loops que rodean un nodo entero:** si empiezan y acaban en el mismo lado, `elkjs` puede devolver `null` en casi
  todas las coordenadas. Este port reserva sitio en los cuatro lados.
- **`FIXED_RATIO` en un nodo sin tamaño:** la proporción es `NaN`, y el resultado, inservible en ambos, puede no coincidir.
- **`STRETCH_WIDTH` con nodos sin tamaño:** ELK no termina nunca si unos nodos tienen tamaño y otros no. Este port
  devuelve un error, también cuando los tamaños son demasiado dispares.
- **`BF_MODEL_ORDER` y `DF_MODEL_ORDER` con etiquetas en medio de una arista:** ELK no siempre les encuentra capa, y
  entonces falla o pierde la arista. Este port devuelve un error. Tampoco
  dan capa a los puertos exteriores al norte y al sur, cuyas aristas pueden salir mal en ambos y no coincidir.
- **`SCC_CONNECTIVITY` y `SCC_NODE_TYPE` con más de 128 nodos:** ELK compara por identidad los números que da a los nodos,
  y a partir de ahí agrupa mal los ciclos y puede no terminar. Este port los agrupa bien.
- **Estrategias `INTERACTIVE` con puertos exteriores:** ELK recuerda los límites del grafo anterior, así que su resultado
  depende de lo que haya calculado antes. Este port no, y `tests/oracle/elk.js` corrige `elkjs` para comparar.
- **Nodos flexibles con self loops en `NETWORK_SIMPLEX`:** ELK recuerda qué puertos hay en cada lado de un nodo, pero no
  que los self loops añaden otros después. Suele acabar en un error interno, y a veces en otro resultado. Este port usa los
  puertos reales, y `tests/oracle/elk.js` corrige `elkjs` para comparar.
- **`NETWORK_SIMPLEX` con puertos al norte o al sur que conectan hacia dentro:** ELK confunde los nodos de dentro con los
  del nivel que está colocando. Este port no los tiene en cuenta, y `tests/oracle/elk.js` corrige `elkjs` para comparar.
- **Capas `INTERACTIVE` con `layerConstraint` y etiquetas en medio de una arista:** si la restricción deja la arista al
  revés, ELK falla o mueve la etiqueta a otra capa. Este port la deja donde está, así que el resultado puede no coincidir.
- **`SPLINES` con aristas que ELK no sabe seguir:** si una arista llega a un puerto exterior por el lado equivocado, o da
  vueltas entre puertos exteriores, ELK falla con un error interno o no termina. Este port devuelve `Error.InvalidGraph`.
- **`nodePromotion` según el orden de entrada:** si una arista contradice ese orden, ELK empuja los nodos sin fin; solo para
  cuando pasan de la capa 127, y los deja todos en una. Este port devuelve un error, y también si `BF_MODEL_ORDER` o
  `DF_MODEL_ORDER` han dejado algún nodo sin capa.
- **Particiones con estrategias de ciclos que no las respetan:** pueden cerrar un ciclo, y entonces ELK puede no terminar.
  Este port devuelve un error. En estos casos `tests/oracle/elk.js` hace que `elkjs` también falle.
- **Intercambio voraz o medianas con grafos anidados:** `greedySwitchHierarchical` falla en ELK con un error interno si los
  puertos de un grafo anidado siguen sin un orden fijo, por ejemplo con `considerModelOrder` cuando el primer intento no tiene cruces, y
  `MEDIAN_LAYER_SWEEP`, en algunos grafos con puertos que conectan hacia dentro. Este port devuelve `Error.InvalidGraph`.
- **`cmEnforcedGroupOrders`:** `elkjs` no sabe leer ningún valor de esta opción. Este port la lee como una lista de números,
  pero no se ha podido comparar. Lo mismo ocurre con `wrapping.cutting.cuts` y `wrapping.validify.forbiddenIndices`.
- **`wrapping` y `layerUnzipping`:** en algunos grafos ELK falla con una excepción interna. Este port devuelve
  `Error.InvalidGraph` si una arista fuera a quedar cortada o un nodo sin sitio, y en los demás casos calcula el layout.
- **Comentarios de un nodo interior con `INCLUDE_CHILDREN`:** ELK saca de las capas el puerto auxiliar del comentario, pero
  no su arista, y al colocar los nodos lo confunde con otro. Falla o descoloca nodos; este port coloca los nodos sin esa
  confusión, así que el resultado puede no coincidir.
- **Comentarios de un puerto con `INCLUDE_CHILDREN`:** ELK puede guardar dos veces el mismo puerto y dibujar codos de más en
  la arista del comentario. Este port no lo hace.
- **Comentarios de un puerto del propio grafo:** ELK le quita el puerto a su nodo auxiliar y luego falla en los del norte y
  del sur. Este port lo conserva.
- **`directionCongruency`:** `elkjs` aplica cada modo con el nombre del otro. Este port hace lo mismo.
- **`validify.strategy: LOOK_BACK`:** en Java, una resta desborda y se pierde el corte. Este port hace lo mismo que `elkjs`.
- **Compactación (`postCompaction` y `connectedComponents`):** si las restricciones forman un ciclo, `elkjs` devuelve
  `null` (`Infinity` o `NaN`) en las coordenadas; este port devuelve `Error.InvalidGraph`. Con `SCANLINE` en grafos
  anidados que solo tienen puertos exteriores, `elkjs` calcula un espacio infinito y devuelve `NaN`, mientras que este
  port usa `0`. Con `connectedComponents` y aristas hacia puertos exteriores con varios tramos, `elkjs` falla con
  `returnVal is not defined` (variable sin declarar en el código generado por GWT), y este port calcula el layout.
- **`topdownLayout` con `direction: UP` en el padre:** al invertir el padre verticalmente, ELK muta en sitio el
  `nodeLabels.placement` de los hijos y no lo restaura antes de calcular el interior del hijo. Este port no altera las
  opciones del hijo, así que la posición interior puede diferir en ese caso.
- **`radial` (`WEDGE_COMPACTION`, `RADIAL_COMPACTION`, `EDGE_LENGTH`):** cuando un hijo alineado a un eje tiene el
  mismo tamaño que su padre o radio 0, el detector de solapamiento estricto (`<`) de ELK no detiene la compactación y
  `elkjs` queda en bucle infinito; este port devuelve `Error.InvalidGraph`. En árboles simétricos con
  `optimizationCriteria: EDGE_LENGTH`, empates exactos de longitud pueden elegir un ángulo simétrico por diferencias de
  1 ULP entre `libm` y V8 en `sin`/`cos`.
- **`radial` con `rotation.computeAdditionalWedgeSpace`:** si el primer hijo y el último quedan en lados opuestos, un
  redondeo puede hacer que ELK devuelva `null` en todas las coordenadas. Este port no.
- **`nodeSize.fixedGraphSize` con puertos que conectan hacia dentro:** ELK ajusta el tamaño de todos modos. El sitio para
  puertos y etiquetas solo cuenta si el nodo tiene su propio `nodeSize.minimum`. Este port hace lo mismo.
- **`force`:** con `EADES` y nodos justo a distancia 0 (`1/d²` o `100`), una diferencia en el último decimal de `Math.log`
  puede cambiar de rama y acabar en otro resultado. Lo mismo pasa si una etiqueta cae justo sobre un codo de su arista. Con `repulsivePower` en aristas opuestas entre los mismos nodos, ELK no
  termina si dos codos caen en el mismo sitio; este port los separa, y `tests/oracle/elk.js` hace que `elkjs` falle.
- **`stress`:** la cola de prioridad de `elkjs` se desordena al quitar un elemento, y entonces calcula mal las distancias
  entre nodos, sobre todo en grafos de más de diez. La de Java no lo hace. Este port da las distancias correctas, así que
  el resultado puede no coincidir con `elkjs`; `tests/oracle/elk.js` lo corrige para comparar.

## Diseño

`Graph` guarda nodos, puertos, aristas y etiquetas en `Vec`s, y los relaciona con índices tipados (`NodeId`,
`PortId`, `EdgeId`, `LabelId`), porque Blood no tiene referencias compartidas implícitas.

`src/layered` trabaja sobre su propio modelo (`Arena`), como el `LGraph` de ELK. `layout.blood` encadena las fases:
ciclos (`cycles`), capas (`layering`, y `layerers`, `model_order` e `interactive` para las demás estrategias), cruces (`crossings`, `crossing_counter`, `greedy_switch`, e `input_order` para el orden de entrada), posición (`placers`, que elige entre
`placement`, `linear_segments` y `simplex_placement`) y trazado (`routing`, `segments` y `splitting` para
aristas ortogonales; `polyline` y `splines` para las demás). `partitions`,
`promotion` y `high_degree` cambian las capas antes o después de calcularlas. `cuts` y `wrapping` cortan el
grafo en filas, `unzipping` reparte los nodos de una capa entre varias, `hypernodes` mueve los hipernodos, `comments` aparta los comentarios y los vuelve a poner junto a su nodo, y `compactor`, `post_compaction` y `component_compaction` cierran huecos entre capas y entre componentes. `network_simplex` sirve
tanto para las capas como para las posiciones.
Los puertos se tratan en `ports`, `constraints` y `lateral` (los del norte y del sur); las etiquetas de aristas, en
`labels`; los self loops, en `loops`. Los puertos del propio grafo se representan con nodos auxiliares (`external`, `layer_rules`);
`nested` divide las aristas que cruzan niveles y las vuelve a unir. El tamaño de los nodos según puertos y etiquetas se
calcula en `src/core/sizing.blood`.

Además de `direction`, espaciados, `padding`, prioridades y semilla, admite las
opciones de `HANDLED` en `settings.blood`; cualquier otra que cambiaría el resultado se rechaza.

## Licencia

EPL-2.0, como ELK, del que este código deriva. Véase `LICENSE.md`.
