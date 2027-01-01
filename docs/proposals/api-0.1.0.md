# Propuesta de API pública para elk-blood 0.1.0

Estado: **revisada e implementada** en la rama `api-publica`. Fecha: 2027-01-01. Base: `main` en `9336a77`.

La API vigente es la de `src/graph.blood`. Al implementarla se precisaron estos puntos:

- `InvalidOption` lleva también `message`, que dice si falla el nombre o el valor.
- `set_pos` mide desde la esquina del dueño, como el anexo y el JSON, y no desde la del grafo. Se probó lo segundo, pero al
  restar la posición del padre se pierde el último decimal, y ELK deja de ver que un puerto está justo en el borde.
- `set_pos` sobre el grafo o una arista, y `add_label` sobre una etiqueta, hacen que `layout()` falle con `InvalidGraph`.
- Un tamaño o una posición que no es un número finito también falla en `layout()`.
- Solo nodos y puertos necesitan un identificador único, como en el JSON; las aristas pueden repetirlo.
- Un nombre de algoritmo desconocido ya falla en `set_option`, y una opción que este port no interpreta da `Unsupported`.
- `edge_sections` devuelve `Vec<Vec<Point>>`.

## Contexto para quien revisa

elk-blood es un port a Blood 0.0.28 del Eclipse Layout Kernel (ELK) 0.12.2: recibe un grafo y calcula posiciones, tamaños y
el trazado de las aristas. Hoy su única función documentada es `elk.layout_json(texto)`, que lee y escribe el mismo JSON que
elkjs. El repositorio es privado, pero será una librería abierta, así que lo que salga en la `0.1.0` será difícil de cambiar.

Problemas que se quieren resolver:

- Desde Blood hay que escribir el grafo como texto JSON y volver a leer el resultado.
- Instalar la librería obliga a conceder los permisos `Env` y `Stdio`, solo porque el paquete incluye el `main` del programa
  de línea de comandos.
- No está dicho qué parte es estable.

## Uso propuesto

```blood
let g = elk.Graph.new()
g.set_option(.Graph, "elk.direction", "DOWN")?
g.set_option(.Graph, "elk.hierarchyHandling", "INCLUDE_CHILDREN")?

let shop = g.add_node("shop", 0.0, 0.0)
let cart = g.add_child(shop, "cart", 80.0, 40.0)
let pay = g.add_child(shop, "pay", 80.0, 40.0)
let out = g.add_port(pay, "out", 8.0, 8.0)
let bank = g.add_node("bank", 80.0, 40.0)

let _ = g.add_edge("cart-pay", .Node(cart), .Node(pay))
let charge = g.add_edge("charge", .Port(out), .Node(bank))

let res = g.layout()?

res.size()               // 128 × 221
res.node_rect(pay)       // x: 24, y: 84, 80 × 40
res.edge_points(charge)  // (64, 132) → (64, 169)
```

`elk.layout_json(texto)` no cambia.

## Firmas

Todos los tipos públicos viven directamente en el espacio de nombres `elk`:

```blood
@derive(Copy, Eq, Hash, Show) pub struct NodeId { priv i: u64 }
@derive(Copy, Eq, Hash, Show) pub struct PortId { priv i: u64 }
@derive(Copy, Eq, Hash, Show) pub struct EdgeId { priv i: u64 }
@derive(Copy, Eq, Hash, Show) pub struct LabelId { priv i: u64 }

@derive(Copy, Eq, Show) pub enum End { Node { id: NodeId }, Port { id: PortId } }
@derive(Copy, Eq, Show) pub enum Item { Graph, Node { id: NodeId }, Port { id: PortId }, Edge { id: EdgeId }, Label { id: LabelId } }
@derive(Copy, Eq, Show) pub struct Point { pub x: f64 = 0.0, pub y: f64 = 0.0 }
@derive(Copy, Eq, Show) pub struct Rect { pub x: f64 = 0.0, pub y: f64 = 0.0, pub width: f64 = 0.0, pub height: f64 = 0.0 }

pub fn Graph.new() -> Graph
pub fn Graph.set_size(mut g: Graph, width: f64, height: f64)
pub fn Graph.add_node(mut g: Graph, id: str, width: f64, height: f64) -> NodeId
pub fn Graph.add_child(mut g: Graph, parent: NodeId, id: str, width: f64, height: f64) -> NodeId
pub fn Graph.add_port(mut g: Graph, node: NodeId, id: str, width: f64, height: f64) -> PortId
pub fn Graph.add_edge(mut g: Graph, id: str, source: End, target: End) -> EdgeId
pub fn Graph.set_pos(mut g: Graph, item: Item, x: f64, y: f64)
pub fn Graph.set_option(mut g: Graph, item: Item, option: str, value: str) fails { Error }
pub fn Graph.layout(g: Graph) -> Layout fails { Error }

pub fn Layout.size(l: Layout) -> Point
pub fn Layout.node_rect(l: Layout, node: NodeId) -> Rect
pub fn Layout.port_rect(l: Layout, port: PortId) -> Rect
pub fn Layout.label_rect(l: Layout, label: LabelId) -> Rect
pub fn Layout.edge_points(l: Layout, edge: EdgeId) -> Vec<Point>
```

Previstas para completar la `0.1.0`: `Graph.add_label(mut g, item, text, width, height) -> LabelId`, aristas con varios
tramos (`Layout.edge_sections`) y sus puntos de unión (`Layout.edge_junction_points`).

## Decisiones

1. **Coordenadas absolutas.** La API mide todo desde la esquina del grafo. En el JSON de ELK cada nodo se mide desde su grupo
   y cada arista desde su contenedor, lo que complica dibujar. El JSON no cambia. Con `topdownLayout` y `scaleFactor`, se
   documenta que `node_rect` / `edge_points` reflejan las coordenadas del layout sin aplicar escalado visual.
2. **Separar `Graph` (entrada) de `Layout` (resultado).** `g.layout()` clona el grafo interno antes de ejecutar
   `elk.core.layout` y devuelve un `elk.Layout` inmutable. Esto garantiza que:
   - Llamar a `g.layout()` varias veces sobre el mismo `Graph` (p. ej. cambiando una opción entre llamadas) es seguro e
     idempotente, evitando que mutaciones internas de ELK (`MARGINS`, `HIERARCHY_HANDLING`, `whiteSpaceElimination`,
     compactaciones sucesivas en `disco`/`spore`) contaminen corridas posteriores.
   - No se pueden leer coordenadas antes de calcular el layout.
3. **Tipos propios y opacos en `elk.*`.** Solo `elk.*` es estable; los módulos internos (`elk.graph`, `elk.layered`,
   `elk.core`…) pueden cambiar. Por eso `NodeId`, `PortId`, `EdgeId`, `LabelId`, `End`, `Item`, `Point` y `Rect` se definen
   en `elk` (sin obligar a importar `elk.graph`), con índice `priv i: u64` en los IDs para impedir construir índices
   arbitrarios.
4. **Posiciones y tamaños iniciales.** `Graph.set_pos(item, x, y)` y `Graph.set_size(width, height)` permiten usar desde
   Blood algoritmos que dependen de geometría inicial (`fixed`, `disco`, `sporeCompaction`, `sporeOverlap`, estrategias
   `INTERACTIVE`, `fixedGraphSize` y `topdownLayout`).
5. **Opciones como texto, con los nombres de ELK y validación estricta.** Sirve la documentación de ELK y no hay que mantener
   más de 200 nombres propios. Un solo `set_option(item, option, value)` cubre grafo, nodos, puertos, aristas y etiquetas.
   Las opciones desconocidas o con valor inválido devuelven `Error.InvalidOption` (distinguiendo opción no reconocida vs valor
   inválido, sin aceptar valores `Raw` arbitrarios en opciones conocidas). En JSON se siguen ignorando, como en elkjs.
6. **Validación de IDs duplicados en `layout()`.** Los métodos `add_node` / `add_child` / `add_port` / `add_edge` no fallan,
   para no obligar a escribir `?` en cada llamada al construir el grafo. La unicidad de identificadores se verifica al inicio
   de `layout()` (devolviendo `Error.InvalidGraph`), excluyendo el nodo raíz implícito para que un usuario pueda nombrar un
   nodo `"root"` sin colisiones inesperadas.
7. **Cuatro tipos de error fijos:** `InvalidJson`, `InvalidGraph`, `InvalidOption` y `Unsupported`. Blood exige tratar todos
   los casos de un `enum` en un `catch`, así que añadir uno después rompería el código de los usuarios.
8. **Programa de línea de comandos en otro paquete**, `cli/`, dentro del mismo repositorio. La librería se instala entonces
   sin permisos `Env`/`Stdio`. Se compila con `blood build elk.cli.main -o build/elk`, actualizando CI y README.
9. **IDs de otro grafo.** Pasar un `NodeId` creado en otro `Graph` no se detecta en tiempo de compilación; para `0.1.0` se
   documenta como precondición (los índices `priv` ya evitan fabricación manual; un `graph_id` interno puede añadirse si se
   quiere detección en runtime sin cambiar la API).

## Alcance de la 0.1.0

Incluye lo anterior (`Graph`, `Layout`, `add_label`, `port_rect`, `label_rect`, `edge_sections`, `edge_junction_points`),
validación de IDs repetidos en `layout()`, pruebas que comparen la API con `layout_json` sobre los mismos grafos (incluidos
grafos anidados y algoritmos con posiciones iniciales), separación de `cli/` y documentación con ejemplos.

Queda para después: convertir entre `Graph` y JSON, valores tipados para las opciones y dibujar SVG desde Blood.

## Qué se comprobó

Con un prototipo inicial en una copia temporal del proyecto:

- El ejemplo compila y da las mismas coordenadas que el mismo grafo en JSON, ya pasadas a absolutas.
- `elk.directoin` devuelve `InvalidOption`.
- Con el programa separado en `cli/`, otro paquete instala la librería y la usa sin conceder permisos.
- El programa separado da la misma salida que el actual con `examples/tree.json`.

Pendiente al implementar: pasar la batería completa de tests (`blood test`) y las pruebas de equivalencia `API == layout_json`
incluyendo el nuevo diseño `Graph` / `Layout`.

## Decisiones cerradas en la revisión

1. **Coordenadas:** absolutas por defecto (documentando `topdownLayout` / `scaleFactor`).
2. **Opciones:** texto validado para `0.1.0`.
3. **Firma de opciones:** un solo `set_option(item, option, value)` con `Item`.
4. **Jerarquía:** `add_node` y `add_child` separados.
5. **IDs duplicados:** detectados en `layout()`, sin reservar `"root"` frente a nodos del usuario.
6. **IDs de otro grafo:** documentado en `0.1.0` (con `priv i: u64` en los IDs).
7. **Llamar `layout()` dos veces:** seguro e idempotente al devolver `elk.Layout` sobre un clon interno.
8. **Tipos públicos:** `NodeId`, `PortId`, `EdgeId`, `LabelId`, `End`, `Item`, `Point` y `Rect` viven en `elk.*`.

## Anexo: esquema de implementación

`src/api.blood`:

```blood
namespace elk

@derive(Copy, Eq, Hash, Show) pub struct NodeId { priv i: u64 }
@derive(Copy, Eq, Hash, Show) pub struct PortId { priv i: u64 }
@derive(Copy, Eq, Hash, Show) pub struct EdgeId { priv i: u64 }
@derive(Copy, Eq, Hash, Show) pub struct LabelId { priv i: u64 }

@derive(Copy, Eq, Show) pub enum End { Node { id: NodeId }, Port { id: PortId } }
@derive(Copy, Eq, Show) pub enum Item { Graph, Node { id: NodeId }, Port { id: PortId }, Edge { id: EdgeId }, Label { id: LabelId } }
@derive(Copy, Eq, Show) pub struct Point { pub x: f64 = 0.0, pub y: f64 = 0.0 }
@derive(Copy, Eq, Show) pub struct Rect { pub x: f64 = 0.0, pub y: f64 = 0.0, pub width: f64 = 0.0, pub height: f64 = 0.0 }

/// A graph to lay out.
pub struct Graph {
    priv inner: elk.graph.Graph
    priv registry: elk.options.Registry
}

/// The computed geometry of a laid-out graph.
pub struct Layout {
    priv inner: elk.graph.Graph
}

pub fn Graph.new() -> Graph {
    let inner = elk.graph.Graph.new()
    let _ = inner.add_node("", .None)
    Graph { inner: move inner, registry: elk.options.Registry.new() }
}

priv const ROOT: elk.graph.NodeId = elk.graph.NodeId { i: 0 }

pub fn Graph.set_size(mut g: Graph, width: f64, height: f64) {
    g.inner.nodes[0].rect.width = width
    g.inner.nodes[0].rect.height = height
}

pub fn Graph.add_node(mut g: Graph, id: str, width: f64, height: f64) -> NodeId {
    g.add_child(NodeId { i: 0 }, id, width, height)
}

pub fn Graph.add_child(mut g: Graph, parent: NodeId, id: str, width: f64, height: f64) -> NodeId {
    let node = g.inner.add_node(id, .Some(elk.graph.NodeId { i: parent.i }))
    g.inner.nodes[node.i].rect = elk.graph.Rect { width, height }
    NodeId { i: node.i }
}

pub fn Graph.add_port(mut g: Graph, node: NodeId, id: str, width: f64, height: f64) -> PortId {
    let port = g.inner.add_port(id, elk.graph.NodeId { i: node.i })
    g.inner.ports[port.i].rect = elk.graph.Rect { width, height }
    PortId { i: port.i }
}

pub fn Graph.add_edge(mut g: Graph, id: str, source: End, target: End) -> EdgeId {
    let edge = g.inner.add_edge(id, ROOT)
    let to_inner = { e: End => match e { .Node(n) => elk.graph.End.Node(elk.graph.NodeId { i: n.i }), .Port(p) => elk.graph.End.Port(elk.graph.PortId { i: p.i }) } }
    g.inner.add_source(edge, to_inner(source))
    g.inner.add_target(edge, to_inner(target))
    g.inner.edges[edge.i].container = g.inner.best_container(edge) ?? ROOT
    EdgeId { i: edge.i }
}

pub fn Graph.set_pos(mut g: Graph, item: Item, x: f64, y: f64) {
    match item {
        .Graph => { g.inner.nodes[0].rect.x = x; g.inner.nodes[0].rect.y = y }
        .Node(id) => { g.inner.nodes[id.i].rect.x = x; g.inner.nodes[id.i].rect.y = y }
        .Port(id) => { g.inner.ports[id.i].rect.x = x; g.inner.ports[id.i].rect.y = y }
        .Label(id) => { g.inner.labels[id.i].rect.x = x; g.inner.labels[id.i].rect.y = y }
        .Edge(_) => {}
    }
}

pub fn Graph.set_option(mut g: Graph, item: Item, option: str, value: str) fails { Error } {
    let ok = match item {
        .Graph => g.registry.apply_checked(mut g.inner.nodes[0].props, option, value)
        .Node(id) => g.registry.apply_checked(mut g.inner.nodes[id.i].props, option, value)
        .Port(id) => g.registry.apply_checked(mut g.inner.ports[id.i].props, option, value)
        .Edge(id) => g.registry.apply_checked(mut g.inner.edges[id.i].props, option, value)
        .Label(id) => g.registry.apply_checked(mut g.inner.labels[id.i].props, option, value)
    }
    if !ok { fail Error.InvalidOption { option: option.clone(), value: value.clone() } }
}

pub fn Graph.layout(g: Graph) -> Layout fails { Error } {
    validate_unique_ids(g.inner)?
    let copy = g.inner.clone()
    elk.core.layout(mut copy, g.registry, ROOT)?
    Layout { inner: move copy }
}

pub fn Layout.size(l: Layout) -> Point {
    Point { x: l.inner.nodes[0].rect.width, y: l.inner.nodes[0].rect.height }
}

priv fn origin(g: elk.graph.Graph, node: elk.graph.NodeId) -> Point {
    let at = Point {}
    let here: Option<elk.graph.NodeId> = .Some(node)
    while here is .Some(id) {
        at.x += g.nodes[id.i].rect.x
        at.y += g.nodes[id.i].rect.y
        here = g.nodes[id.i].parent
    }
    at
}

pub fn Layout.node_rect(l: Layout, node: NodeId) -> Rect {
    let at = origin(l.inner, elk.graph.NodeId { i: node.i })
    let r = l.inner.nodes[node.i].rect
    Rect { x: at.x, y: at.y, width: r.width, height: r.height }
}

pub fn Layout.edge_points(l: Layout, edge: EdgeId) -> Vec<Point> {
    let at = origin(l.inner, l.inner.edges[edge.i].container)
    if l.inner.edges[edge.i].sections.is_empty() { return [] }
    [Point { x: p.x + at.x, y: p.y + at.y } for p in l.inner.edges[edge.i].sections[0].points()]
}
```

Añadido a `elk.Error`: `InvalidOption { option: str, value: str }`.

Manifiestos, con `src/cli/main.blood` movido a `cli/src/main.blood`:

```blood
// workspace.blood
Workspace { members: [".", "cli"], toolchain: "0.0.28" }

// package.blood
Package { name: "elk", version: "0.1.0" }

// cli/package.blood
Package { name: "elk.cli", entry: "elk.cli.main", deps: [Dep { name: "elk" }] }
```
