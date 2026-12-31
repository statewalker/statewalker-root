using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = ( services = [ (name="main", worker = .w), (name="disk", disk=(path="/tmp/trial/inside/data", writable=true)) ], sockets=[(name="http", address="127.0.0.1:18791", http=(), service="main")] );
const w :Workerd.Worker = ( modules=[(name="worker", esModule=embed "load-from-inside.worker.js")], compatibilityDate="2026-11-01", durableObjectNamespaces=[(className="Box", uniqueKey="box", enableSql=true)], bindings=[(name="BOX", durableObjectNamespace="Box")], durableObjectStorage=(localDisk="disk") );
