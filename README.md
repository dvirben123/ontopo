# Ontopo — Real-Time Notification System

A fully containerized, event-driven notification system built as a Full-Stack Team Lead home assignment.
Single command to run. Zero external dependencies beyond Docker.

---

## Screenshots

### Dashboard — broadcast view (user3)
![Dashboard broadcast view](docs/screenshots/dashboard-user3.png)

> user3 is connected. The notification feed shows a mix of **Broadcast** system alerts (39) and **Personal** targeted messages (11). The stats row at the top gives an at-a-glance count of total, unread, personal, and broadcast notifications. The "Generate Events" panel on the left lets you fire events directly from the UI to test the full pipeline in real time.

### Dashboard — personal view (user1)
![Dashboard personal view](docs/screenshots/dashboard-user1.png)

> user1 is connected. The feed is dominated by **Personal** notifications (21) — order confirmations, payment receipts, reservation confirmations — each scoped exclusively to this user's SSE stream. Broadcast messages (29) are interleaved as they arrive for all users. The blue dot on unread items disappears once you click to mark as read.

### Notification panel — read/unread states + dropdown (user1)
![Notification panel](docs/screenshots/notification_panel.png)

> The bell icon in the top-right corner shows a **badge with the unread count (4)**. Clicking it opens the notification dropdown. Items with a **blue dot** are unread; items without a dot have been read. The panel header shows the live SSE connection status ("Live — connected as user1") and a "Mark all read" button that clears all dots in one click. Personal and Broadcast notifications are interleaved in the same dropdown, each labelled with a coloured badge.

### Mobile — collapsed dashboard (user1)
![Mobile collapsed dashboard](docs/screenshots/mobile-collapsed.png)

> The responsive layout on a narrow viewport. The top bar collapses to logo + connection pill + bell icon + hamburger. The four stat cards reflow to a 2×2 grid. The event generator and notification feed stack vertically below.

### Mobile — hamburger menu open (user1)
![Mobile menu open](docs/screenshots/mobile-menu-open.png)

> Tapping the hamburger slides down the mobile navigation panel. It contains the nav tabs (Dashboard / Kafka Monitor) and the user selector dropdown. Selecting a user or navigating closes the panel automatically.

---

## Quick Start

```bash
docker compose up --build
```

| URL | Service |
|-----|---------|
| http://localhost:5173 | Vue 3 notification center (frontend) |
| http://localhost:3000 | NestJS notification service (API) |
| http://localhost:8080 | Redpanda Console (Kafka UI) |

---

## Technical Decisions & Trade-offs

A quick reference for evaluators — the full reasoning is in the numbered sections below.

| Decision | Choice | Key reason | Trade-off accepted |
|----------|--------|-----------|-------------------|
| **Message broker** | Kafka (Redpanda) | Consumer groups give each pod its own offset; partitions scale write throughput linearly; messages are replayable | Higher operational complexity than RabbitMQ |
| **Database** | MongoDB 7 | Native document model — each notification is a self-contained document; flexible `payload` field; native horizontal sharding by `userId` | Weaker multi-document ACID guarantees vs PostgreSQL; operational familiarity lower for many teams |
| **Real-time transport** | SSE (not WebSocket) | Unidirectional push is all we need; works through every proxy/CDN without config; NestJS `@Sse()` is one decorator | Lost native browser `EventSource` reconnect (we need `Authorization` header support), so exponential-backoff reconnect is implemented manually in `useSSE.ts` |
| **SSE auth** | Fetch-based stream | `EventSource` API does not support custom headers; fetch with `Authorization: Bearer` header is the correct pattern | Slightly more reconnect logic vs native `EventSource` |
| **Container orchestration** | EKS (Kubernetes) | KEDA scales pods directly on Kafka consumer lag; `StatefulSet` enables partition affinity; richer ecosystem (Prometheus, Argo) | More complex than ECS Fargate for small teams |
| **Schema management** | Mongoose `@Schema` + `SchemaFactory` | Schema defined in code via decorators; indexes declared alongside the schema | MongoDB is schema-less at the storage layer — enforce validation in the application (Mongoose) and via JSON Schema validators if needed |
| **JWT** | Symmetric HS256 | Simple for a single-service demo | Must switch to RS256 (asymmetric) when multiple services need to verify tokens independently |
| **Fan-out** | In-memory RxJS Subject | Perfect for a single-replica deployment; zero dependencies | Breaks in multi-replica — must replace with Redis Pub/Sub before horizontal scaling (see §13) |

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [Event Flow](#2-event-flow)
3. [Kafka vs RabbitMQ](#3-kafka-vs-rabbitmq)
4. [EKS vs ECS for Production Scale](#4-eks-vs-ecs-for-production-scale)
5. [Pods ↔ Kafka Partition Alignment](#5-pods--kafka-partition-alignment)
6. [Database: PostgreSQL vs MongoDB](#6-database-postgresql-vs-mongodb)
7. [SSE vs WebSocket](#7-sse-vs-websocket)
8. [Autoscaling and Load Balancing](#8-autoscaling-and-load-balancing)
9. [Monitoring, Alerting and Reliability](#9-monitoring-alerting-and-reliability)
10. [Vue Frontend — Component Structure](#10-vue-frontend--component-structure)
11. [API Reference](#11-api-reference)
12. [Database Schema](#12-database-schema)
13. [Environment Variables](#13-environment-variables)
14. [Engineering Improvements](#14-engineering-improvements)
    - [13.1 Index Improvements](#131--index-improvements-mongodb--implemented)
    - [13.2 Redis Cache Layer](#132--redis-cache-layer)
    - [13.3 MongoDB Migration](#133--mongodb-migration--completed)
    - [13.4 Message Deduplication](#134--message-deduplication--implemented)
15. [Local Development](#15-local-development)

---

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          docker-compose                              │
│                                                                      │
│   Browser                                                            │
│   ┌─────────────────────┐                                            │
│   │  Vue 3 SPA          │◀── nginx serves static assets             │
│   │  (notification-     │                                            │
│   │   center :5173)     │──── POST /api/events ──────────────────┐  │
│   │                     │◀─── GET  /api/notifications/stream      │  │
│   │                     │          (SSE, long-lived)              │  │
│   └─────────────────────┘                                         │  │
│            │ /api/* proxy (nginx strips prefix)                   │  │
│            ▼                                                       │  │
│   ┌──────────────────────────────────────────┐                    │  │
│   │  notification-service  :3000  (NestJS)   │◀───────────────────┘  │
│   │                                          │                        │
│   │  ┌──────────┐  ┌──────────┐  ┌────────┐ │                        │
│   │  │ AuthMod  │  │ EventsMod│  │Notifs  │ │                        │
│   │  │ JWT sign │  │ Kafka    │  │Module  │ │                        │
│   │  │ /auth/   │  │ producer │  │SSE +   │ │                        │
│   │  │ token    │  │          │  │history │ │                        │
│   │  └──────────┘  └────┬─────┘  └───┬────┘ │                        │
│   │                     │            │RxJS  │                        │
│   │          ┌──────────┘     Subject│fan-  │                        │
│   │          ▼                  out  │      │                        │
│   │  ┌───────────────┐              │      │                        │
│   │  │ Kafka Consumer│──────────────┘      │                        │
│   │  │ (KafkaJS)     │──── save ──▶ MongoDB :27017                   │
│   │  └───────────────┘                                               │
│   └──────────────────────────────────────────┘                       │
│            │ produce                                                  │
│            ▼                                                          │
│   ┌─────────────────────────────────────────┐                        │
│   │  Redpanda (Kafka-compatible)  :9092      │                        │
│   │  Topic: notifications.v1                 │                        │
│   │  Partitions: 3  ·  Replicas: 1           │                        │
│   └─────────────────────────────────────────┘                        │
│                                                                      │
│   ┌─────────────────────┐   ┌────────────────────────┐              │
│   │  MongoDB 7          │   │  Redpanda Console :8080 │              │
│   │  notifications coll │   │  (Kafka topic UI)       │              │
│   └─────────────────────┘   └────────────────────────┘              │
└─────────────────────────────────────────────────────────────────────┘
```

### Services

| Service | Technology | Port | Role |
|---------|-----------|------|------|
| `redpanda` | Redpanda v23 (Kafka API) | 19092 | Message broker, 3-partition topic |
| `redpanda-console` | Redpanda Console v2 | 8080 | Kafka management UI |
| `init-kafka` | One-shot container | — | Creates `notifications.v1` topic |
| `mongo` | MongoDB 7 | 27017 | Persistent notification history |
| `notification-service` | NestJS 10 + KafkaJS | 3000 | REST API · Kafka producer+consumer · SSE |
| `notification-center` | Vue 3 + Vite + nginx | 5173→80 | SPA frontend |

---

## 2. Event Flow

```
User clicks "Send"
        │
        ▼
POST /api/events  (JWT in Authorization header)
        │
        ▼
EventsService.publishEvent()
        │  Kafka message: { type, userId?, title, message, payload, timestamp }
        ▼
Redpanda broker — topic notifications.v1
        │  partitioned by key (userId for targeted, random for broadcast)
        ▼
KafkaConsumerService.eachMessage()
        │
        ├── NotificationsService.saveNotification()
        │         └── Mongoose → db.notifications.insertOne()
        │
        └── eventSubject.next(savedNotification)   ← global RxJS Subject
                  │
                  ├── SSE subscriber for user1  (filter: userId === 'user1' || type === 'system_alert')
                  ├── SSE subscriber for user2  (filter: userId === 'user2' || type === 'system_alert')
                  └── SSE subscriber for userN  …
```

**Key design note:** The `Subject` is in-memory per process. In a single-replica deployment this is fine. For multi-replica, the Subject is replaced by Redis Pub/Sub so every pod that holds SSE connections receives the fan-out signal regardless of which pod ran the Kafka consumer (see §5).

---

## 3. Kafka vs RabbitMQ

### Why Kafka wins for a notification system at scale

| Dimension | Kafka (Redpanda) | RabbitMQ |
|-----------|-----------------|---------|
| **Model** | Distributed commit log — consumers read at their own offset | Message queue — broker pushes, consumers ACK and message is removed |
| **Message retention** | Configurable (hours → forever). Consumers can replay from any offset. | Message is gone after ACK. No replay without a dead-letter queue. |
| **Fan-out** | Multiple consumer groups each get their own full copy of every message | Competing consumers within one queue split messages — you need separate queues (exchanges + bindings) per consumer group, which becomes complex |
| **Horizontal scale** | Add partitions → add consumer instances. Throughput scales linearly. | Horizontal scale requires sharded queues or mirrored queues — non-trivial. |
| **Ordering** | Guaranteed per partition (same userId → same partition = ordered delivery) | Per-queue ordering, breaks on competing consumers |
| **Backpressure** | Consumer controls its lag. A slow consumer doesn't block producers. | A backed-up queue puts memory/disk pressure on the broker. |
| **Observability** | Consumer lag is a first-class metric (visible in Redpanda Console) | DLQ depth + queue depth, but lag per consumer is indirect |
| **Operational complexity** | Higher initial setup; Redpanda eliminates ZooKeeper entirely | Simpler to start, but harder to operate at scale |

### When RabbitMQ is the better choice

RabbitMQ is better for **task queues** where each message should be processed by *exactly one* worker and then deleted — e.g., sending an email, processing a payment, resizing an image. The broker's ACK + requeue semantics are purpose-built for this.

For a **notification system** we need the opposite: every consumer pod needs to see every message, and we benefit from replay (rebuilding notification history if a pod crashes mid-batch). Kafka's log model is a natural fit.

---

## 4. EKS vs ECS for Production Scale

### Why EKS (Kubernetes on AWS) over ECS

| Capability | EKS (Kubernetes) | ECS (AWS-native) |
|-----------|-----------------|-----------------|
| **Kafka-aware autoscaling** | KEDA (Kubernetes Event-Driven Autoscaler) scales pods directly on Kafka consumer lag metric | No native consumer-lag autoscaling; custom CloudWatch metrics + Step Scaling needed |
| **Partition affinity** | `StatefulSet` + partition assignment annotation lets each pod "own" specific partitions | ECS tasks are stateless; partition assignment is random per consumer group |
| **Pod disruption budgets** | Gracefully rebalance Kafka partitions during rolling deploy, never drop below N running consumers | ECS has no equivalent; rolling deploys can cause rebalance storms |
| **Ecosystem** | Prometheus, Grafana, Jaeger, KEDA, Argo — all Kubernetes-native | AWS-proprietary tooling only |
| **Multi-cloud / portability** | Workload runs identically on EKS, GKE, AKS, or bare-metal | Locked to AWS |
| **Cluster autoscaler** | Karpenter (or Cluster Autoscaler) provisions nodes in response to pending pods | ECS auto-scales tasks but EC2 capacity via ASG is slower and less reactive |
| **Secrets management** | Kubernetes Secrets + External Secrets Operator + AWS Secrets Manager | Task Definition + SSM Parameter Store — simpler but less composable |

### ECS advantages (where it wins)

ECS is simpler to operate for small teams with no Kubernetes experience. Its Fargate mode removes node management entirely. If your notification service is low-traffic and you have no Kubernetes operators, ECS is cheaper to run and easier to debug. The Kafka-aware scaling and partition affinity below are why EKS is preferred for a system that truly needs to grow.

---

## 5. Pods ↔ Kafka Partition Alignment

This is the core scaling contract in any Kafka-based system:

> **Hard rule:** within a consumer group, the number of active consumers equals the number of partitions at maximum. Extra consumers sit idle.

### Current state (dev)

```
notifications.v1:  [ partition-0 ]  [ partition-1 ]  [ partition-2 ]
                        │                  │                  │
                    notification-service pod (single instance consumes all 3)
```

### Horizontal scale (3 pods = 3 partitions)

```
notifications.v1:  [ partition-0 ]  [ partition-1 ]  [ partition-2 ]
                        │                  │                  │
                      pod-0             pod-1              pod-2
                   (consumer A)      (consumer B)       (consumer C)
```

Kafka's group coordinator ensures each partition is owned by exactly one pod at a time. Ordering within a partition is preserved.

### Traffic spike: scale to 9 partitions → 9 pods

```
# Step 1 — repartition the topic (no data loss, new messages go to new partitions)
rpk topic alter-config notifications.v1 --set partition_count=9

# Step 2 — KEDA HorizontalPodAutoscaler kicks in automatically
```

KEDA manifest example:

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: notification-service-scaler
spec:
  scaleTargetRef:
    name: notification-service
  minReplicaCount: 3
  maxReplicaCount: 9           # matches partition count
  triggers:
    - type: kafka
      metadata:
        bootstrapServers: redpanda:9092
        consumerGroup: notification-service-group
        topic: notifications.v1
        lagThreshold: "50"     # scale up when lag > 50 messages per partition
```

### SSE fan-out in a multi-pod cluster

The in-memory RxJS Subject only works in a single process. In multi-pod deployment, a Redis Pub/Sub layer bridges between pods:

```
Kafka consumer on pod-1
        │ consumed message
        ├── save to MongoDB
        └── PUBLISH to Redis channel "notifications"
                  │
        ┌─────────┴──────────┐
     pod-1                pod-2                pod-3
  SUBSCRIBE               SUBSCRIBE            SUBSCRIBE
     │                       │                     │
  filter by                filter by           filter by
  local SSE users         local SSE users     local SSE users
```

This ensures a user connected to pod-3 receives a message even if pod-1 was the Kafka consumer for that partition.

---

## 6. Database: PostgreSQL vs MongoDB

### Current choice: MongoDB 7

MongoDB was chosen for this assignment. Each notification is a self-contained document — there are no multi-table joins, no foreign keys, and the `payload` field benefits directly from MongoDB's native document model. The schema maps cleanly: one collection, one document per notification. The Mongoose `@Schema` / `@Prop` decorator pattern integrates cleanly with NestJS and keeps type definitions in one place.

### Collection schema (Mongoose)

```
Collection: notifications
{
  _id:       ObjectId   (auto-generated; exposed as id: string via toJSON transform)
  userId:    String     (null for system_alert)
  type:      String     ('user_notification' | 'system_alert')
  title:     String
  message:   String
  payload:   Object     (null if not provided)
  isRead:    Boolean    (default: false)
  createdAt: Date       (auto-set by Mongoose timestamps option)
}

Indexes:
  { userId: 1, createdAt: -1 }
  { type: 1, createdAt: -1 }
  { userId: 1, createdAt: -1 }  partialFilterExpression: { isRead: false }
```

The `toJSON` transform converts `_id` (ObjectId) to `id` (string) and removes `__v` so the REST API response shape is identical to what the Vue frontend expects — no frontend changes needed.

---

### Comparison: PostgreSQL partitioning vs MongoDB sharding

Both solve "how do we distribute data across multiple nodes/disks as the table grows", but they do it very differently.

#### PostgreSQL table partitioning

Partitioning in PostgreSQL splits one logical table into physical sub-tables on the **same server** (or read-replicas). It is about query performance and maintenance, not horizontal distribution.

```sql
-- Range partition by month
CREATE TABLE notifications (…) PARTITION BY RANGE (created_at);
CREATE TABLE notifications_2025_01 PARTITION OF notifications
  FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');
CREATE TABLE notifications_2025_02 PARTITION OF notifications
  FOR VALUES FROM ('2025-02-01') TO ('2025-03-01');
```

The query planner automatically prunes partitions: `WHERE created_at > '2025-06-01'` only scans the relevant sub-tables.

**Limitation:** All partitions live on the same primary node. Scaling write throughput requires Citus (distributed PostgreSQL extension) or a managed solution like Aurora.

#### MongoDB sharding

MongoDB sharding is genuine horizontal distribution across separate physical nodes (shards). Each shard is an independent replica set.

```
Shard 1:  userId range A–G
Shard 2:  userId range H–P
Shard 3:  userId range Q–Z
```

A `mongos` router reads the shard key from the query and routes it to the correct shard transparently. Adding a shard increases both storage capacity and write throughput proportionally.

---

### Pros and Cons

| | **PostgreSQL** | **MongoDB** |
|---|---|---|
| **ACID transactions** | Full, row-level + multi-statement | Document-level (multi-document transactions available but costly) |
| **Schema strictness** | Strong schema enforcement | Schema-less by default (flexible, but easy to corrupt data) |
| **Query language** | SQL — expressive joins, window functions, aggregations | MQL — powerful for documents, joins via `$lookup` are expensive |
| **JSONB / flexible payload** | Supported natively, indexed | Native document model — every field is a JSON field |
| **Horizontal write scale** | Needs Citus or Aurora for true distribution | Native sharding — designed for it from day 1 |
| **Read replicas** | Native streaming replication | Native replica sets |
| **Operational complexity** | Lower — battle-tested tooling (pgAdmin, DBeaver, Flyway) | Moderate — mongos, config servers, replica sets |
| **Best sharding key for notifications** | N/A (partitioning by `created_at` or `user_id` range) | `userId` — evenly distributes user data across shards, keeps a user's notifications co-located |
| **Notifications-specific fit** | Excellent for current scale (< 100M rows). JSONB covers flexible payloads. | Better fit at 1B+ rows or when you need per-user horizontal isolation |

### Verdict

**MongoDB is the right call for this system.** Notifications are self-contained documents — there are no multi-table joins, no relational constraints, and the `payload` field is a natural fit for MongoDB's document model. The Mongoose ODM integrates seamlessly with NestJS via `@nestjs/mongoose`, and the compound indexes defined on the schema cover all three live queries without any additional migration tooling.

PostgreSQL remains the better choice when you have complex relational queries, strict multi-statement ACID requirements, or an existing team deeply familiar with SQL. For a pure notification history store with a flexible per-event payload, MongoDB eliminates the impedance mismatch between the application object model and the storage layer entirely.

---

## 7. SSE vs WebSocket

### What each technology is

**Server-Sent Events (SSE)** — a standardized HTTP/1.1 mechanism where the server opens a response with `Content-Type: text/event-stream` and keeps it alive, pushing newline-delimited `data:` frames. Unidirectional: server → client only.

**WebSocket** — a protocol upgrade from HTTP to a full-duplex, bidirectional TCP channel. Either side can send frames at any time.

### Why SSE is correct for this system

| Concern | SSE | WebSocket |
|---------|-----|-----------|
| **Communication direction** | Server → client only | Bidirectional |
| **What we need** | Push notifications to users | Push notifications — no need for client→server push |
| **HTTP infrastructure compatibility** | Works through every HTTP proxy, CDN, and load balancer without configuration | Requires `Connection: Upgrade` support; some corporate proxies and CDN configurations block WS |
| **NestJS integration** | `@Sse()` decorator — one line, returns an `Observable<MessageEvent>` | Requires `@nestjs/websockets` + socket adapter (socket.io or ws) |
| **Reconnection** | Built into the browser's `EventSource` API (auto-reconnects, sends `Last-Event-ID`) | Manual reconnect logic required |
| **Sticky sessions / load balancing** | SSE is just HTTP — standard round-robin or least-connections works | Stateful upgrade handshake — typically requires sticky sessions or a central WS broker (socket.io + Redis adapter) |
| **Multiplexing** | One stream per connection; multiple event types via `event:` field | Multiplexed natively; one connection handles all message types |
| **Resource usage** | Light — kept-alive HTTP response | Slightly higher overhead per connection due to the WS frame protocol |
| **Auth header** | `EventSource` API does not support custom headers — must use fetch-based SSE or token in query string | Headers supported on the upgrade handshake |

### Our implementation choice

We use **fetch-based SSE** (not the native `EventSource`) precisely to support the `Authorization: Bearer <token>` header:

```ts
// useSSE.ts
const response = await fetch('/api/notifications/stream', {
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: 'text/event-stream',
  },
})
const reader = response.body.getReader()
// read loop...
```

The trade-off is we lose `EventSource`'s automatic reconnect, so we implement it ourselves with exponential backoff.

### When WebSocket would be the right choice

If the requirements change to include **bidirectional real-time interaction** — live chat, collaborative editing, presence indicators, typing-state — WebSocket is the right tool. For notifications that only flow server → client (the classic use case), SSE keeps the stack dramatically simpler. There is no chat, no cursor sync, no client-initiated push in this system.

---

## 8. Autoscaling and Load Balancing

### HTTP layer — load balancing notification-service

SSE connections are long-lived HTTP responses. Unlike WebSocket upgrades, they do not require sticky sessions — every SSE request carries a JWT, and the server re-establishes its RxJS subscription from scratch on each connect. This means a standard round-robin load balancer (ALB or NGINX Ingress) works correctly with no affinity configuration needed.

```
Browser
  │  GET /notifications/stream (Authorization: Bearer <jwt>)
  ▼
AWS ALB (or NGINX Ingress Controller)
  ├── notification-service pod-0   (partition-0 consumer, N SSE connections)
  ├── notification-service pod-1   (partition-1 consumer, N SSE connections)
  └── notification-service pod-2   (partition-2 consumer, N SSE connections)
```

ALB health check target: `GET /health` → must return HTTP 200 before pod receives traffic.

### Application-level autoscaling — KEDA on Kafka lag

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: notification-service
spec:
  scaleTargetRef:
    name: notification-service
  minReplicaCount: 3          # never below partition count
  maxReplicaCount: 9          # hard ceiling = partition count
  cooldownPeriod: 60
  triggers:
    - type: kafka
      metadata:
        bootstrapServers: redpanda:9092
        consumerGroup: notification-service-group
        topic: notifications.v1
        lagThreshold: "50"    # scale up when any partition falls 50 messages behind
```

Scale-up path: consumer lag exceeds threshold → KEDA creates HPA → new pod scheduled → Kafka rebalances partitions → lag clears. New partitions must be created beforehand to keep the 1-pod-per-partition contract (see §5).

### Node-level autoscaling — Karpenter

Karpenter replaces the Cluster Autoscaler. When a pod is `Pending` (no node capacity), Karpenter provisions an EC2 node in under 60 seconds using a `NodePool` that matches the pod's resource requests. It consolidates underutilised nodes during quiet periods to reduce cost.

### Frontend scaling — CDN + static assets

The Vue SPA is a static bundle served by nginx. In production it is deployed to an S3 bucket behind CloudFront. No autoscaling required — CDN edge nodes handle any traffic volume. The nginx container is only needed in local/Docker development.

### Summary

| Layer | Mechanism | Trigger |
|-------|-----------|---------|
| HTTP routing | ALB round-robin | Always-on |
| Application pods | KEDA HPA on Kafka lag | Lag > 50 msgs/partition |
| Kafka partitions | Manual `rpk topic alter-config` | Ops decision at capacity milestones |
| EC2 nodes | Karpenter `NodePool` | Pod stays `Pending` > 30s |
| Frontend | CloudFront CDN | Always-on, no scaling needed |

---

## 9. Monitoring, Alerting and Reliability

### Metrics — Prometheus + Grafana

Install `@willsoto/nestjs-prometheus` to expose a `/metrics` endpoint in Prometheus format. Key metrics to instrument:

| Metric | Type | Alert threshold |
|--------|------|----------------|
| `kafka_consumer_lag` | Gauge | > 500 messages for > 2 min |
| `sse_active_connections` | Gauge | sudden drop > 50% in 1 min |
| `http_request_duration_ms` | Histogram | p99 > 2 000 ms |
| `notification_save_errors_total` | Counter | rate > 0 for 5 min |
| `db_connection_pool_waiting` | Gauge | > 10 waiting for > 30s |

Grafana dashboard panels: Kafka lag per partition, SSE connections over time, request latency heatmap, DB pool utilisation.

### Distributed tracing — OpenTelemetry → Jaeger

Instrument with `@opentelemetry/sdk-node`. Add trace context to:
- Incoming HTTP requests (auto-instrumented via `@opentelemetry/instrumentation-http`)
- Kafka produce/consume (manual span around `producer.send()` and `eachMessage`)
- Database queries (auto-instrumented via `@opentelemetry/instrumentation-pg`)

This lets you answer "why did this notification take 800 ms to reach the SSE stream?" by following a single trace across HTTP → Kafka → consumer → DB → Subject → SSE.

### Structured logging — Pino → Loki

Replace `console.log` / NestJS default logger with Pino (JSON output):

```ts
// main.ts
const app = await NestFactory.create(AppModule, {
  logger: new Logger(),  // swap for PinoLogger
})
```

Ship logs to Grafana Loki. Useful query: `{app="notification-service"} |= "error"` — shows all errors across all pods in one stream.

### Alerting rules (PagerDuty / OpsGenie)

| Alert | Condition | Severity |
|-------|-----------|----------|
| KafkaConsumerLagHigh | lag > 500 for 2 min | Warning |
| KafkaConsumerLagCritical | lag > 5 000 for 5 min | Critical |
| DBConnectionExhausted | pool waiting > 10 for 30s | Critical |
| SSEConnectionsDrop | drop > 50% in 60s | Warning |
| NotificationSaveErrors | error rate > 0 for 5 min | Critical |
| PodCrashLooping | restart count > 3 in 10 min | Critical |

### Reliability patterns already in place

| Pattern | Where |
|---------|-------|
| Health endpoint | `GET /health` — Docker + Kubernetes liveness/readiness probe |
| Kafka producer retry | 10 retries with 1s initial backoff (`connectWithRetry`) |
| Kafka consumer retry | 10 retries with 3s initial backoff |
| SSE client reconnect | Exponential backoff, max 10 retries, cap 30s (`useSSE.ts`) |
| MongoDB reconnect | `serverSelectionTimeoutMS: 30000`; Mongoose retries on connection loss automatically |
| Docker healthchecks | All 4 infrastructure services have `healthcheck` + `depends_on: condition: service_healthy` |

### Reliability patterns to add for production

- **Dead Letter Topic** — `notifications.v1.dlq` — messages that fail processing after N retries are routed here for inspection rather than being dropped silently
- **Circuit breaker** — wrap DB calls with `cockatiel` or `nestjs-resilience`; if MongoDB is unavailable, fail fast and return a degraded response rather than queuing thousands of blocked connections
- **Graceful shutdown** — on `SIGTERM`, stop consuming new Kafka messages, drain in-flight DB writes, close SSE streams cleanly before the process exits
- **Multi-AZ deployment** — spread pods across at least 2 Availability Zones using `topologySpreadConstraints` so a single AZ outage does not take down all instances

---

## 10. Vue Frontend — Component Structure

```
src/
├── App.vue                          ← Root: auth, SSE connection, view routing
│
├── components/
│   ├── AppNavbar.vue                ← Sticky header: nav, connection status, user selector
│   ├── EventGenerator.vue           ← Send user_notification or system_alert via REST
│   ├── KafkaMonitor.vue             ← Real-time Kafka produced/consumed event split-view
│   ├── NotificationBell.vue         ← Bell icon + unread badge + dropdown toggle
│   ├── NotificationFeed.vue         ← Popover panel listing recent notifications
│   ├── NotificationItem.vue         ← Individual notification row (click to mark read)
│   └── ui/
│       ├── Badge.vue                ← Color-variant label chip (blue / red / amber / green)
│       └── Button.vue               ← Styled button (default / blue / destructive / ghost)
│
├── composables/
│   ├── useSSE.ts                    ← Fetch-based SSE with exponential backoff reconnect
│   └── useKafkaMonitorSSE.ts        ← SSE for the Kafka monitor stream endpoint
│
└── stores/
    ├── useNotificationStore.ts      ← Pinia: auth, notifications, isLoading, error, setConnected
    └── useKafkaMonitorStore.ts      ← Pinia: produced/consumed Kafka events for monitor view
```

### Component responsibilities

#### `App.vue`
The application shell. Owns the top-level connection lifecycle:
1. Renders `AppNavbar` and passes connection state down as props
2. On `user-change` event: calls `store.connect(userId)` (gets JWT + loads history), then calls `connectSSE` and `connectMonitorSSE`
3. Switches between the `dashboard` view and the `monitor` view based on `activeView`
4. Renders `store.error` as a visible error message below the connect buttons so silent failures are surfaced

#### `AppNavbar.vue`
Sticky header with full responsive behaviour:
- **Desktop:** logo · nav tabs · connection pill · user selector · notification bell
- **Mobile:** logo · compact pill · bell · hamburger → slide-down panel with nav + user selector
- Connection pill changes colour: green (online) · red + "Error" (failed) · gray "Offline"
- Reads `store.error` directly (not via prop) to colour the pill and set a tooltip

#### `EventGenerator.vue`
Two-column card for testing the system:
- **User Notification** — picks a random template, replaces `{{placeholders}}`, sends to a selected target user via `POST /api/events`
- **System Alert** — broadcast to all users
- Disabled and shows a warning banner when no JWT token is available (`store.jwtToken` is falsy)

#### `KafkaMonitor.vue`
Split-pane view showing events as they flow through Kafka:
- Left column: **Produced** events (appeared in the Kafka topic)
- Right column: **Consumed** events (processed by the consumer, saved to DB)
- Badges distinguish personal vs broadcast events
- `timeAgo()` helper formats timestamps in relative time
- Driven by `useKafkaMonitorStore` which is populated by a separate SSE stream from `/monitor/stream`

#### `NotificationBell.vue`
Stateful bell icon in the navbar:
- Displays unread count badge with scale-in animation
- Bounces when `store.unreadCount` increases (new notification arrived)
- Toggles `NotificationFeed` popover on click
- Click-outside listener closes the popover automatically

#### `NotificationFeed.vue`
Popover panel anchored below the bell:
- Lists the most recent notifications
- "Mark all read" button
- Animated list with slide-in on new items
- Renders `NotificationItem` for each entry

#### `NotificationItem.vue`
Single notification row:
- Title, message, relative timestamp
- Unread → highlighted background; click calls `store.markAsRead(id)` via `PATCH /notifications/:id/read`
- `user_notification` vs `system_alert` distinguished by icon/badge

### Stores

#### `useNotificationStore`
Central state for the authenticated session:

```ts
// State
notifications   // Notification[]
isConnected     // boolean — true after connect() succeeds
isLoading       // boolean — true during connect() fetch calls
currentUserId   // string
jwtToken        // string
error           // string | null — surfaced in UI, not just console

// Actions
connect(userId)     // POST /auth/token + GET /notifications → sets isConnected
disconnect()        // clears all state
setConnected(bool)  // called by useSSE when stream closes/errors
addNotification()   // deduplication-safe prepend
markAsRead(id)      // PATCH + local state update
markAllAsRead()     // sequential markAsRead for all unread
```

#### `useKafkaMonitorStore`
Tracks the Kafka event pipeline for the Monitor view. Stores `producedEvents` and `consumedEvents` as separate arrays populated by `useKafkaMonitorSSE`.

### Composables

#### `useSSE.ts`
Implements fetch-based SSE since `EventSource` does not support custom headers:
- Opens a `fetch` with `Accept: text/event-stream`
- Streams `ReadableStream` through a `TextDecoder` with line buffering
- Parses `data:` lines into notification objects → `store.addNotification()`
- On stream close or error: calls `store.setConnected(false)` and schedules retry
- Exponential backoff: `delay = min(1000 × 2^retryCount, 30000ms)`, max 10 retries

#### `useKafkaMonitorSSE.ts`
Same mechanics as `useSSE`, but connects to the monitor endpoint and writes to `useKafkaMonitorStore` instead.

---

## 11. API Reference

### Auth

#### `POST /auth/token`
```json
// Request
{ "userId": "user1" }

// Response
{ "access_token": "eyJ..." }
```

### Events

#### `POST /events` — JWT required
```json
// Targeted
{ "type": "user_notification", "userId": "user1", "title": "...", "message": "..." }

// Broadcast
{ "type": "system_alert", "title": "...", "message": "..." }
```

### Notifications

#### `GET /notifications?userId=user1` — JWT required
Returns last 50 notifications for the user (personal + system alerts), sorted newest first.

#### `GET /notifications/stream` — JWT required
SSE stream. First frame is `init` event with unread count; subsequent frames are `Notification` objects.

#### `PATCH /notifications/:id/read` — JWT required
Marks a single notification as read.

### Health

#### `GET /health`
Returns `{ "status": "ok" }`. Used by Docker healthcheck and Kubernetes liveness probe.

---

## 12. Database Schema

```
Collection: notifications   (MongoDB 7)

Field       Type        Notes
─────────────────────────────────────────────────────────────────
_id         ObjectId    Auto-generated; exposed as id: string via toJSON
userId      String      null for system_alert documents
type        String      'user_notification' | 'system_alert'
title       String      Required
message     String      Required
payload     Object      null if not provided
isRead      Boolean     Default: false
createdAt   Date        Auto-set by Mongoose timestamps option
```

Indexes (defined in `notification.schema.ts`):
```
{ userId: 1, createdAt: -1 }
{ type: 1, createdAt: -1 }
{ userId: 1, createdAt: -1 }  partialFilterExpression: { isRead: false }
```

Mongoose creates indexes automatically on startup (equivalent to TypeORM `synchronize: true`).

---

## 13. Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP server port |
| `JWT_SECRET` | `ontopo-secret` | JWT signing secret (use RS256 + KMS in production) |
| `KAFKA_BROKERS` | `redpanda:9092` | Comma-separated broker list |
| `KAFKA_TOPIC` | `notifications.v1` | Topic to produce/consume |
| `MONGODB_URI` | `mongodb://mongo:27017/ontopo` | MongoDB connection string |

---

## 14. Engineering Improvements

Three independent improvements that each solve a real bottleneck as the system grows. They are ordered by impact-to-effort ratio.

---

### 13.1 — Index Improvements (MongoDB) ✅ Implemented

The three live queries in `NotificationsService` are covered by compound indexes defined directly in `notification.schema.ts` and created automatically by Mongoose on startup.

#### Query-by-query analysis

**Query 1 — `findByUser` (called on every user connect)**
```js
{ $or: [{ userId }, { type: 'system_alert' }] }
sort: { createdAt: -1 }, limit: 50
```
The `{ userId: 1, createdAt: -1 }` index covers the personal branch and delivers rows in sort order without a separate sort step. The `{ type: 1, createdAt: -1 }` index covers the `system_alert` branch.

**Query 2 — `getUnreadCount` (called on every SSE connect)**
```js
{ $or: [{ userId, isRead: false }, { type: 'system_alert', isRead: false }] }
```
The partial index `{ userId: 1, createdAt: -1 }` with `partialFilterExpression: { isRead: false }` only indexes unread documents. As users read notifications, those documents drop out of the index — the index stays small regardless of total history size.

**Query 3 — `markAsRead`**
```js
{ $or: [{ _id: id, userId }, { _id: id, type: 'system_alert' }] }
```
`_id` is the ObjectId primary key — this is already a single-document lookup by the primary key, no additional index needed.

#### Indexes in `notification.schema.ts`

```js
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ type: 1, createdAt: -1 });
NotificationSchema.index(
  { userId: 1, createdAt: -1 },
  { partialFilterExpression: { isRead: false } },
);
```

#### Why partial indexes matter here

`getUnreadCount` is called on every SSE connection open. In a busy system with millions of stored notifications per user, a full `(userId, isRead)` index would grow with history. The partial filter `{ isRead: false }` only indexes the rows that are actually unread — the index stays small regardless of total history size.

---

### 13.2 — Redis Cache Layer

Redis serves three distinct jobs here. They happen to all use the same Redis instance but are architecturally independent.

#### Job 1 — Notification history cache

`findByUser` hits MongoDB on every SSE connect. If 1 000 users reconnect after a deploy, that is 1 000 identical queries in seconds.

```
Cache key:   notif:history:{userId}
TTL:         60 seconds
Strategy:    Cache-aside (read-through, write-invalidate)
Invalidate:  on saveNotification() for that userId, and on any system_alert save
```

```ts
// NotificationsService.findByUser — with cache
async findByUser(userId: string): Promise<NotificationDocument[]> {
  const cached = await this.redis.get(`notif:history:${userId}`)
  if (cached) return JSON.parse(cached)

  const rows = await this.notificationModel.find({ ... }).sort({ createdAt: -1 }).limit(50).exec()
  await this.redis.setex(`notif:history:${userId}`, 60, JSON.stringify(rows))
  return rows
}

// saveNotification — invalidate affected caches
await this.redis.del(`notif:history:${notification.userId}`)
// broadcast invalidates everyone — use a wildcard scan or a dedicated key
await this.redis.del('notif:history:broadcast:dirty')
```

#### Job 2 — Unread count cache

`getUnreadCount` fires on every SSE stream open, before the initial `init` event is sent. It is the first database hit in the critical path for user connection latency.

```
Cache key:   notif:unread:{userId}
TTL:         30 seconds (short — stale count is visible to user)
Invalidate:  on saveNotification(), on markAsRead(), on markAllAsRead()
```

Because unread count changes frequently (every notification received, every click), the TTL acts as a safety net rather than the primary invalidation path. Explicit `DEL` on every write keeps it accurate.

#### Job 3 — JWT token cache

The current `POST /auth/token` signs a new JWT on every call. JWT signing is CPU-bound (HMAC-SHA256). Under load — multiple tabs, reconnects, event generator restarts — this accumulates.

```
Cache key:   auth:jwt:{userId}
TTL:         6 days 23 hours  (JWT expiry is 7 days; small buffer to prevent serving an expired token)
Strategy:    Cache-aside
```

```ts
async getToken(userId: string): Promise<string> {
  const cached = await this.redis.get(`auth:jwt:${userId}`)
  if (cached) return cached

  const token = this.jwtService.sign({ userId }, { expiresIn: '7d' })
  await this.redis.setex(`auth:jwt:${userId}`, 6 * 24 * 60 * 60, token)
  return token
}
```

#### Job 4 — Rate limiting on POST /events (bonus)

Sliding window rate limiter using Redis atomic increment:

```ts
async checkRateLimit(userId: string): Promise<void> {
  const key = `rl:events:${userId}:${Math.floor(Date.now() / 60_000)}`
  const count = await this.redis.incr(key)
  if (count === 1) await this.redis.expire(key, 120)  // 2-minute window
  if (count > 100) throw new TooManyRequestsException()
}
```

#### Job 5 — Redis Pub/Sub replaces the in-memory RxJS Subject (critical for multi-pod)

The current `NotificationsService.eventSubject` is an in-memory `Subject`. In a multi-replica cluster, pod-1 might consume the Kafka message, save it, and push to its Subject — but users connected to pod-2 and pod-3 never see the event.

```
Current (single pod):
  Kafka consumer → Subject.next() → filter → SSE

With Redis Pub/Sub (any number of pods):
  Kafka consumer (any pod) → save DB → PUBLISH "notifications" channel
                                              │
                        ┌─────────────────────┼──────────────────────┐
                     pod-1                  pod-2                  pod-3
                  SUBSCRIBE               SUBSCRIBE              SUBSCRIBE
                  filter → SSE            filter → SSE           filter → SSE
```

This is the only change required to make the notification fan-out truly stateless and horizontally scalable.

#### Redis dependency diagram

```
notification-service
  ├── ioredis client (pub/sub — dedicated connection, cannot multiplex)
  └── ioredis client (commands — cache reads/writes, rate limiting)

redis
  ├── notif:history:{userId}     hash/string, TTL 60s
  ├── notif:unread:{userId}      string, TTL 30s
  ├── auth:jwt:{userId}          string, TTL ~7d
  ├── rl:events:{userId}:{min}   string, TTL 120s
  └── channel: notifications     Pub/Sub channel (no persistence)
```

NestJS packages:
```bash
pnpm add ioredis @nestjs/cache-manager cache-manager-ioredis-yet
```

---

### 13.3 — MongoDB Migration ✅ Completed

This system now runs on MongoDB 7. The migration replaced TypeORM + PostgreSQL with Mongoose + MongoDB across the entire backend. The frontend required zero changes — the `toJSON` transform on the Mongoose schema serialises `_id` (ObjectId) as `id` (string), preserving the existing API response shape.

#### What was changed

| File | Change |
|------|--------|
| `apps/notification-service/package.json` | Removed `@nestjs/typeorm`, `typeorm`, `pg`; added `@nestjs/mongoose`, `mongoose` |
| `src/database/notification.schema.ts` | Replaced TypeORM entity with Mongoose `@Schema` / `@Prop` class + compound indexes |
| `src/app.module.ts` | Replaced `TypeOrmModule.forRoot()` with `MongooseModule.forRoot()` |
| `src/notifications/notifications.module.ts` | Replaced `TypeOrmModule.forFeature()` with `MongooseModule.forFeature()` |
| `src/notifications/notifications.service.ts` | Replaced `@InjectRepository` / `Repository<>` with `@InjectModel` / `Model<>`; rewrote all 4 query methods |
| `docker-compose.yml` | Removed `postgres` service + volume; added `mongo:7` service + `mongo_data` volume |

#### Why MongoDB's sharding model wins at scale

If the system grows beyond hundreds of millions of notifications, MongoDB's native sharding is the path forward. PostgreSQL table partitioning splits one table into sub-tables on the **same primary node** — it improves query pruning but does not increase write throughput. MongoDB sharding distributes data across independent replica sets (shards): adding a shard adds both storage capacity and write throughput.

For a notification system, `userId` is the natural shard key:
- All queries for a user route to a single shard (no scatter-gather)
- Write load distributes evenly across users
- Deleting all notifications for a user is a single-shard operation (GDPR right-to-erasure)

Use a **hashed shard key** to avoid hotspots when userId is UUID-like:

```js
sh.shardCollection("ontopo.notifications", { userId: "hashed" })
```

The `payload` field is a first-class sub-document in MongoDB, enabling dot-notation queries like `{ "payload.orderId": "1234" }` without casting — something that required explicit JSONB operators in PostgreSQL.

---

### 13.4 — Message Deduplication ✅ Implemented

Kafka guarantees **at-least-once delivery** — in crash/restart scenarios the consumer may re-process a message it already handled. Without deduplication this results in duplicate notifications appearing in the feed and database.

#### How it works

Every event is assigned a `messageId` (UUID v4) at publish time and carried through the full pipeline:

```
POST /events  →  EventsService  →  Kafka (message key = messageId)
                                        ↓
                              KafkaConsumerService
                                        ↓
                              NotificationsService.saveNotification()
                                        ↓
                              MongoDB  ← unique sparse index on messageId
```

**Producer (`events.service.ts`)**
- `randomUUID()` is generated once per publish call and attached to the event payload as `messageId`
- The same UUID is passed as the Kafka message `key`, routing messages with the same key to the same partition for consistent ordering

**Schema (`notification.schema.ts`)**
- `messageId: string | null` field added
- A **sparse unique index** is created on `messageId`:
  ```js
  NotificationSchema.index({ messageId: 1 }, { unique: true, sparse: true })
  ```
  `sparse: true` excludes documents where `messageId` is `null`, so legacy or manually-created notifications without a `messageId` are not affected by the constraint

**Service (`notifications.service.ts`)**
- `saveNotification` wraps the insert in a try/catch
- MongoDB error code **`11000`** (duplicate key violation) is caught and **silently skipped** with a `WARN` log instead of throwing — the consumer continues processing subsequent messages without interruption

```ts
} catch (err: any) {
  if (err?.code === 11000) {
    this.logger.warn(`Duplicate notification skipped: messageId=${event.messageId}`);
    return null;
  }
  throw err;
}
```

**Consumer (`notifications.consumer.ts`)**
- Early-returns when `saveNotification` returns `null` (duplicate case), preventing unnecessary downstream work

#### Why this approach

| Property | Behaviour |
|----------|-----------|
| **Idempotent** | Re-delivering the same `messageId` is a no-op |
| **Atomic** | The unique index check is a single MongoDB operation — no separate read-before-write race condition |
| **Backward compatible** | `sparse` index means existing documents with `null` `messageId` are unaffected |
| **Observable** | Skipped duplicates appear as `WARN` log lines, so they are visible in monitoring without polluting error metrics |

---

### Summary

| Improvement | Effort | Impact | Status |
|-------------|--------|--------|--------|
| **Compound + partial indexes** | 1 hour | Eliminates sort overhead and in-memory filtering on every connect | ✅ Done — defined in `notification.schema.ts` |
| **Message deduplication** | 1 hour | Prevents duplicate notifications on Kafka re-delivery; atomic via MongoDB unique index | ✅ Done — `messageId` sparse unique index + error code `11000` handling |
| **Redis cache (history + unread)** | 1 day | Removes DB hits on reconnect bursts; required for multi-pod SSE fan-out | Next priority |
| **Redis Pub/Sub fan-out** | 1 day | Makes SSE fan-out stateless across pods | Before horizontal scaling |
| **MongoDB migration** | 1 week | Horizontal write scale, native sharding, richer payload queries | ✅ Done |

---

## 15. Local Development

```bash
# Infrastructure only
docker compose up redpanda mongo redpanda-console init-kafka

# notification-service
cd apps/notification-service
pnpm install && pnpm start:dev

# notification-center
cd apps/notification-center
pnpm install && pnpm dev        # Vite dev server on :5173 with proxy
```
