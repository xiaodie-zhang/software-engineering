

# INTRODUCTION

## Purpose

### Goals
  * **[G1] Live race data acquisition and persistence:** Continuously acquire live F1 data (high-frequency telemetry, location, lap timing, weather and race-control events) from OpenF1 and persist all records for long-term retrieval.
  * **[G2] On-demand subscriptions for heterogeneous consumers:** Enable enthusiasts (GUI) and third-party developers (API) to specify and subscribe to relevant data subsets without redundant information.
  * **[G3] Historical queries and replay:** Enable retrieval of up to five years of historical race data, including races, driver performance, lap telemetry and weather, for post-race review and multidimensional analysis.
  * **[G4] Concurrency, availability and extensibility:** Support large concurrent workloads and traffic spikes with fault isolation, and enable tenfold growth, new sources and analytics, and other motorsports.

## Scope

### Shared Phenomena
  * *World-Controlled Shared Phenomena:*   
    * OpenF1 provides Formula 1 telemetry, car positions, lap timing, standings, pit stops, weather and race-control events.
    * OpenF1 continuously supplies updates during races.
    * Third-party applications send requests to RacePulse through APIs.
    * Users select sessions, drivers, cars and desired information types.
    * Enthusiasts operate GUI controls for live updates and historical playback, pausing and seeking.
    * Consumers specify, update or cancel subscription filters via GUI or API, including sessions, drivers, telemetry metrics and event types.
    * Consumers submit registration or login credentials through the GUI or developer portal.
    * Registered consumers request account changes or permanent profile deletion.
  * *Machine-Controlled Shared Phenomena:*
    * RacePulse receives and processes race data from OpenF1.
    * The system verifies identities and issues access tokens or returns errors during registration and login.
    * RacePulse persists acquired race information.
    * RacePulse distributes live information according to consumer subscriptions.
    * The GUI renders interactive circuit maps, replay timelines and performance charts.
    * RacePulse returns requested information and query results to third-party applications through APIs.
    * For critical race-control events such as red flags or safety cars, the system pushes high-priority visual, audio or API alerts to subscribers.
    * RacePulse presents requested information in an appropriate form.
    * The system returns structured historical datasets, including lap comparisons, standings evolution, weather and detailed telemetry.
    * The system notifies administrators or consumers of ingestion outages or delivery delays caused by traffic spikes.

### World Phenomena
  * **[WP1]** Formula 1 races take place on physical circuits worldwide, where drivers compete.
  * Cars enter the pit lane for tyre changes and other maintenance.
  * Accidents, mechanical failures and other unexpected events may occur during races.
  * **[WP2]** Car sensors, timing loops and circuit weather stations continuously measure telemetry, positions, lap times and weather.
  * **[WP3]** Stewards and race control monitor safety and issue official decisions, including flags, penalties and safety-car deployment.
  * **[WP4]** OpenF1 aggregates, formats and publishes raw live and historical F1 streams.
  * **[WP5]** Enthusiasts decide to follow live Grands Prix or review past races for viewing or analysis.
  * **[WP6]** Third-party developers design, develop and operate applications relying on F1 data.
  * Weather conditions change during races, including temperature, humidity, pressure and rainfall.

## Definitions, Acronyms, Abbreviations

### Definitions

* **Consumer**: Any human user or external software application that interacts with the RacePulse platform to subscribe to live race feeds or query historical Formula 1 data. The term encompasses both Racing Enthusiasts and Third-Party Systems.  

* **Racing Enthusiast**: A human consumer who accesses the RacePulse platform primarily through its Graphical User Interface (GUI) to follow live Grand Prix sessions, receive race alerts, and replay past races.  

* **Third-Party System (External Software System)**: An external application developed by third-party developers that interacts programmatically with RacePulse via Application Programming Interfaces (APIs) to consume real-time telemetry streams or perform multi-race historical analytics.  

* **OpenF1**: The external open-source data provider acting as the primary source of live and historical Formula 1 session data (including telemetry, car positions, timing, weather, and race-control events) for the RacePulse platform.  

* **Racing Session**: A specific timed Formula 1 track event within a Grand Prix weekend (such as Practice, Qualifying, Sprint, or Race) during which continuous operational and telemetry data is generated.  

* **Car Telemetry**: High-frequency mechanical and operational sensor measurements transmitted from Formula 1 cars—specifically speed, throttle position, brake pressure, gear selection, and engine RPM—sampled at approximately 3.7 samples per second per car.  

* **Car Position & Timing Data**: Geospatial coordinates representing a car's approximate location on the circuit, combined with lap times, sector times, driver standings, interval gaps, and pit-stop records.  

* **Race-Control Event**: Official operational messages and safety interventions issued by race stewards during a session, such as track flags (green, yellow, red, checkered), Safety Car (SC), Virtual Safety Car (VSC), and penalty notifications. Critical race-control events require high-priority, sub-second distribution.  

* **Weather Data**: Meteorological measurements recorded around the circuit during a session, including air temperature, track temperature, humidity, atmospheric pressure, wind speed/direction, and rainfall indicators.  

* **Subscription Filter**: A consumer-defined rule specifying the exact subset of session data (e.g., specific drivers, telemetry metrics, or event categories) that the consumer wishes to receive, preventing the delivery of unrequested data.  

* **Canonical Data Model**: The standardized internal data schema into which RacePulse normalizes heterogeneous incoming records from external data providers before persistence and distribution.  

* **Race Replay**: A GUI feature enabling consumers to reconstruct and visualize a completed historical racing session along an interactive timeline, displaying car movements, intervals, pit stops, and race-control events as they unfolded.  

* **Token-Based Authentication**: A stateless security mechanism in which consumers authenticate their identity using digital credentials—such as JSON Web Tokens (JWT) for GUI sessions or API Keys for external software systems—without relying on server-side session storage.

### Acronyms

* **API**: Application Programming Interface  

* **AY**: Academic Year  

* **DD**: Design Document  

* **F1**: Formula 1  

* **GDPR**: General Data Protection Regulation  

* **GUI**: Graphical User Interface  

* **HTTP / HTTPS**: HyperText Transfer Protocol / HyperText Transfer Protocol Secure  

* **JSON**: JavaScript Object Notation  

* **JWT**: JSON Web Token  

* **RASD**: Requirements Analysis and Specification Document  

* **RDD**: RASD and Design Document  

* **REST**: Representational State Transfer  

* **RPM**: Revolutions Per Minute  

* **SC / VSC**: Safety Car / Virtual Safety Car  

* **SE2**: Software Engineering 2  

* **TLS**: Transport Layer Security  

* **UI**: User Interface

### Abbreviations

* **D**: Domain Assumption  

* **e.g.**: *Exempli gratia* (For example)  

* **G**: Goal  

* **Hz**: Hertz (samples per second)  

* **i.e.**: *Id est* (That is)  

* **PR**: Performance Requirement  

* **R**: Requirement  

* **S**: Scenario  

* **SP**: Shared Phenomenon  

* **UC**: Use Case  

* **WP**: World Phenomenon

## Revision History

* v1.0 (YYYY-MM-DD): Initial submission

## Reference Documents

* \[1\] IEEE Std 830-1998, IEEE Recommended Practice for Software Requirements Specifications.  

* \[2\] Course Assignment RDD AY 2026-2027 Specification Document.

## Document Structure

This Requirements Analysis and Specification Document (RASD) is structured into six main sections to guide the reader from a high-level understanding of the Formula 1 data domain toward rigorous system specifications and formal verification:

* **Section 1 – Introduction**: Defines the overall purpose and high-level goals (\[G\]) of the RacePulse platform, establishes the system boundaries by distinguishing between shared and world phenomena (\[SP\] and \[WP\]), lists domain-specific definitions, acronyms, and abbreviations, and outlines the document's revision history and reference materials.  

* **Section 2 – Overall Description**: Provides a comprehensive product perspective through representative usage scenarios (\[S\]), a conceptual Domain Class Diagram, and State Machine Diagrams illustrating key entity lifecycles. It also summarizes core platform functions, characterizes the different categories of consumers (racing enthusiasts and third-party developers), and states the underlying domain assumptions (\[D\]), dependencies, and operational constraints.  

* **Section 3 – Specific Requirements**: Details the exact technical specifications required for implementation, including external interface requirements (user, hardware, software, and communication interfaces), functional requirements (\[R\]) mapped to goals, use case diagrams and detailed use case specifications (\[UC\]), quantified performance requirements (\[PR\]), design constraints, and software system quality attributes (reliability, availability, security, maintainability, and portability).  

* **Section 4 – Formal Analysis Using Alloy**: Presents the formal modeling and verification of RacePulse's core domain logic and dynamic constraints using Alloy 6, demonstrating model soundness through generated valid worlds and assertion checks.  

* **Section 5 – Effort Spent**: Reports the breakdown of working hours invested by each group member toward completing this deliverable.  

* **Section 6 – References**: Lists the reference documents, software tools utilized during development, and a dedicated disclosure detailing the responsible use of Generative AI tools in accordance with the course Code of Conduct.

# OVERALL DESCRIPTION

In this part, we will describe the product, clarifying its high-level functions and the domain assumptions.

## Product Perspective

This section aims to present a set of representative scenarios that will serve as the basis for the use cases, describing the most relevant interactions between heterogeneous consumers (both human racing enthusiasts and third-party applications) and the RacePulse system.

### Scenarios

  This section presents a set of representative scenarios illustrating how different categories of consumers—ranging from casual Formula 1 enthusiasts to third-party application developers—interact with the RacePulse platform during both live racing sessions and post-race analyses.

  **\[S1\] User registers and configures a custom live-race subscription via GUI** Marco is a Formula 1 enthusiast who wants to follow an upcoming Grand Prix in real time without being overwhelmed by raw telemetry data. Before the race starts, Marco accesses the RacePulse web/mobile GUI and completes the registration form by providing his username, email address, and password. After logging in, he navigates to the subscription settings panel to customize his live feed. Specifically, he selects the active racing session and specifies his interests: real-time circuit positions for all cars, lap times, driver intervals, weather updates, and major race-control events (such as flags and safety-car deployments), while excluding high-frequency mechanical telemetry. Once he confirms his preferences, RacePulse saves his subscription profile and prepares his personalized live dashboard.

  **\[S2\] Racing enthusiast follows a live session and receives urgent race-control alerts** During the live Formula 1 race, Marco opens his RacePulse GUI dashboard. As the platform continuously ingests data from OpenF1, Marco sees the cars moving along the interactive circuit map, updated driver standings, and interval gaps within two seconds of the events occurring on track. Midway through the race, a major collision happens on track, and race control deploys the Safety Car followed by a Red Flag. Recognizing the critical nature of these race-control events, RacePulse prioritizes their distribution and displays a prominent visual and audio alert on Marco’s screen within one second of receiving the signal from OpenF1. Thanks to this timely notification, Marco immediately understands why the cars are slowing down and entering the pit lane.

  **\[S3\] Third-party developer registers an external application and subscribes to high-frequency telemetry via API** Elena is a software developer building a specialized third-party analytics application that visualizes real-time braking and throttle performance for specific Formula 1 drivers. She accesses the RacePulse developer portal, creates an account, and generates an API authentication token. Using the RacePulse REST and streaming APIs, Elena programmatically registers a subscription filtering exclusively for high-frequency car telemetry (speed, throttle, brake, gear, and RPM at \~3.7 Hz) and pit-stop events for two selected drivers. Once the session begins, Elena’s external application receives a continuous, low-latency data stream containing only the requested subset of telemetry, allowing her software to render live performance charts without wasting bandwidth on unrelated data.

  **\[S4\] Racing enthusiast replays a past race via GUI** Luca, another Formula 1 fan, missed Sunday’s Grand Prix due to travel and wants to experience the race progression the following evening. He logs into RacePulse via the GUI, opens the historical archive section, and selects the specific Grand Prix from the past season. Within three seconds, RacePulse retrieves the persisted session data and loads the race replay interface. Luca uses the timeline controls to start, pause, and fast-forward the race, observing the evolution of car positions on the circuit, lap-by-lap intervals, pit-stop strategies, and the exact moments when weather conditions changed or yellow flags were waved.

  **\[S5\] Third-party application queries historical data for multi-race performance and telemetry analysis** A motorsport data-science team operates an external software system that evaluates driver consistency across multiple seasons. Through the RacePulse historical API, the external system submits analytical queries to retrieve a specific driver's lap and sector times across five consecutive races, the ambient and track weather conditions at particular timestamps, and detailed telemetry logs for the fastest laps. RacePulse queries its multi-year persistent storage and returns the initial structured results within three seconds for standard lap queries, followed by the complete telemetry dataset for deeper offline analysis.

  **\[S6\] Consumer updates subscription filters and handles external data provider interruptions** During a busy race weekend, Elena notices that her third-party application also needs track temperature data to correlate tire degradation with braking points. While the session is active, she sends an API request to update her active subscription by adding weather condition updates to her existing telemetry filter, and RacePulse seamlessly starts including weather packets in her stream. Later in the session, OpenF1 experiences a brief network slowdown causing a temporary burst of delayed packets upon recovery. Instead of dropping incoming records, RacePulse buffers the spike in workload and delivers all queued telemetry packets in chronological order with a slight, controlled delay, ensuring Elena’s application experiences zero data loss.

  **\[S7\] User manages account profile and unsubscribes/deletes account** At the end of the Formula 1 season, Marco decides to clean up his online subscriptions. He logs into the RacePulse GUI, navigates to his account settings, and first modifies his notification preferences to pause live alerts during the off-season. Later, if he chooses to permanently delete his account, he confirms his password in the profile settings; RacePulse revokes his active subscriptions and removes his personal profile data while preserving all official historical Formula 1 race records in the platform's persistent repository.

### Domain Class Diagram

![Domain class diagram][image1]


The domain class diagram presents the core entities and structural relationships of RacePulse at a high level.

**User** is an abstract class generalizing human users interacting with the platform. It has two subclasses:

* **Guest:** An unauthenticated user who can access public racing information and basic functionality.

* **RegisteredUser:** A user with a registered account who accesses functions according to their role; specialized into RacingEnthusiast and ThirdPartyDeveloper.

**Consumer** generalizes entities consuming RacePulse racing information and has two subclasses:

* **RacingEnthusiast:** A registered user accessing live and historical racing information via the GUI, including interactive maps, performance analysis and replay.

* **ThirdPartyApplication:** External software accessing racing information programmatically via the RacePulse API.

A ThirdPartyDeveloper manages zero or more ThirdPartyApplications, each associated with one developer. Each application may have multiple APICredentials for authenticated API access.

**Subscription** represents personalized consumer preferences. A consumer may create zero or more subscriptions, each belonging to one consumer.

Subscription and FilterRule have a **composition** relationship: each subscription contains one or more rules that cannot exist independently of it. Rules specify sessions, drivers, data categories and telemetry metrics of interest.

The racing domain consists of several related entities:

* **RaceMeeting:** A Formula 1 Grand Prix comprising one or more sessions.

* **RaceSession:** An individual practice, qualifying, sprint or race session held at a particular Circuit.

* **Circuit:** The physical track, which may host multiple sessions over time.

* **Driver:** A driver participating in Formula 1 sessions.

* **Car:** A racing car used in a session.

* **Team:** A Formula 1 racing team.

**SessionEntry** represents the participation of a driver, car and team in a particular session. A session may contain multiple entries; each entry refers to one session, driver, car and team. This models their relationship in a session rather than as a permanent binding.

**SessionData** is an abstract class representing information obtained from ExternalDataProvider. A session may have zero or more records, each belonging to one session. This permits sessions that have not yet started or produced data.

SessionData is further specialized into:

* **DriverSessionData:** Information associated with a specific entry, including telemetry, position, lap timing, standings and pit stops.

* **WeatherData:** Environmental measurements during a session, including temperature, humidity, rainfall and wind.

* **RaceControlEvent:** Official session events, including flags, safety-car interventions and announcements.

DriverSessionData is specialized into TelemetryData, LocationData, LapTimingData, StandingData and PitStopData, sharing common attributes while retaining category-specific information.

RaceSession and SessionData have an ordinary **association**, without strong lifecycle dependency. Historical information is retained according to platform retention requirements for queries, analysis and replay.

Auxiliary types and enumerations, including DateTime, Duration, Identifier, SessionType, SessionStatus, SubscriptionStatus and DataCategory, are defined separately for consistency and readability.

### State Diagrams

![User account lifecycle][image2]


*The User Account Lifecycle State Machine represents the different states of a user account within the RacePulse platform. Initially, a user interacts with the platform as a Guest. After creating an account, the user becomes Registered and can log in to enter the Active state. An active user can access the functionalities associated with their role and modify their personal information. Third-party developers can also obtain API credentials for their applications. Users may log out or delete their accounts. After account deletion, they may interact with the platform again as guests.*

![Data subscription lifecycle][image3]


*The Data Subscription Lifecycle State Machine describes the different states of a subscription within RacePulse. Once a consumer successfully creates a subscription, it becomes Active. The consumer can modify the filtering rules according to their preferences, including racing sessions, drivers, telemetry metrics, weather information, and race-control events. An active subscription may be temporarily deactivated and subsequently reactivated. Both active and inactive subscriptions may be cancelled, terminating the distribution of data associated with the subscription.*

![Racing data stream lifecycle][image4]


*The Racing Data Stream Lifecycle State Machine represents the different states of a racing data stream managed by RacePulse.*

*Once communication with the external data provider is established, the system enters the Streaming state, during which racing information is continuously collected, validated, cleaned, stored, and distributed according to consumers' subscriptions.*

*During temporary workload peaks, incoming data is buffered until sufficient processing capacity becomes available. If communication with the external provider is interrupted, the system attempts to reconnect and resume data acquisition.*

*When data acquisition ends, the system processes and persistently stores the remaining pending information before completing the acquisition process. Stored racing information is retained for at least five years and remains available for historical queries, analysis, and replay.*

## Product Functions

* **Consumer and Account Management**
  Support registration, password/token login, profile and notification preferences, and permanent account deletion (terminate subscriptions and erase personal data while preserving official historical race data).

* **Live Data Ingestion and Persistence**
  Continuously acquire live F1 data from OpenF1 (approximately 3.7 Hz telemetry, positions, lap/sector timing, standings, pit stops, weather and race control), normalize and store it for at least five years.

* **Custom Subscriptions and Filtering**
  Allow GUI enthusiasts and API systems to create, modify and cancel filters by session, driver, data type or event type, receiving only relevant information.

* **Low-Latency Real-Time Distribution**
  Match live data to subscribers; deliver at least 95% of regular packets within two seconds and prioritize critical events within one second. Buffer traffic spikes to minimize data loss.

* **Historical Query and Race Replay**
  Support queries over five years of data (first results within three seconds for regular queries) and interactive GUI replay with play, pause, speed and seek controls.

## User Characteristics



* **Racing enthusiasts (registered human users):** F1 fans with basic web/mobile skills and no programming requirement. They configure live subscriptions, view interactive positions and standings, receive urgent alerts, replay races and manage accounts through the GUI.

* **Third-party applications (registered external systems):** Programmatic consumers operated by developers or analysts familiar with network protocols and structured formats such as JSON. They obtain credentials via the developer portal/API, subscribe to high-frequency telemetry subsets and query historical data across years.

* **Unregistered users:** Visitors to the public homepage before authentication. They may browse basic platform information and register, but cannot configure subscriptions, receive live feeds or query historical archives.

## Assumptions, Dependencies and Constraints

This section identifies domain assumptions, dependencies and constraints necessary to understand how requirements achieve system goals in their operating environment.

### Domain Assumptions

*Draft assumptions retained for group confirmation.*
* **[D1] External source availability:** OpenF1 operates normally during races.
* **[D2] External data conformance:** F1 data is supplied at agreed rates (approximately 3.7 samples/s/car for telemetry and positions), with valid formats, consistent timestamps and unique race IDs.
* **[D3] External data fidelity:** OpenF1 telemetry, positions, timing and race-control events are sufficiently accurate and complete to represent physical events and race progress.
* **[D4] Network connectivity:** Public Internet infrastructure supports stable connections between RacePulse, external sources and consumers.
* **[D4] Consumer runtime environment:** GUI users have Internet-connected devices capable of rendering modern web/mobile interfaces; API systems support standard protocols (HTTP/WebSocket) and parse returned data.
* **[D5] Lawful consumer behavior:** Consumers use authorized interfaces and subscriptions without malicious DDoS attacks or protocol tampering.
* **[D6] Valid accounts and credential management:** Users and developers accessing restricted data or subscriptions possess valid email addresses or developer credentials and safeguard authentication information.
* **[D7] Subscription modification and cancellation:** Consumers may modify filters or cancel subscriptions/queries at any time; the system supports stopping ongoing delivery.
* **[D8] Structured interfaces for future sources:** New external sources, physical track devices and other motorsports are assumed to provide machine-readable structured interfaces.

### Dependencies

* **OpenF1 data source**
  The platform relies on OpenF1 for live and historical F1 data and schemas.

* **Network and browser/API protocols**
  Depend on HTTPS/TLS and client support for standard web, HTTP and WebSocket protocols.

* **Circuit maps and time reference**
  Depend on circuit coordinates/layout and consistent timestamps to align positions, lap timing, weather and events.
    

### Constraints

* **Privacy and account deletion**
  Personal data must comply with GDPR-like privacy and deletion rules; erase personal profiles while retaining official race records.

* **Scale and evolution**
  Initially support at least 10,000 concurrent GUI users and up to 100 external systems, race-time availability of at least 99.9%, retention of at least five years and tenfold growth without fundamental redesign, including new sources and motorsports.

# SPECIFIC REQUIREMENTS

## External Interface Requirements

RacePulse interacts with human users, third-party applications and external racing data providers through interfaces enabling live and historical access, subscription configuration and analysis.

### User Interfaces

RacePulse provides guest browsing pages, an enthusiast GUI and a developer portal. Interfaces should be intuitive, consistent and accessible through modern web browsers.

The guest interface shall allow users to:

* Access the homepage.

* Browse public session, driver and team information.

* View basic race results and session information.

* Register or log in.

![Guest interface][image5]


**Racing enthusiast GUI**

The GUI shall allow enthusiasts to:

* Register, log in and log out.

* Configure and manage subscriptions according to personal interests.

* Select sessions, drivers and racing data categories.

* View live positions, lap times, standings and gaps through an interactive circuit map.

* Access historical racing information and analyze data.

* Replay historical races through interactive timeline controls.

* Receive relevant race-control events and notifications according to subscriptions.

The interface shall provide appropriate feedback when information is unavailable, input is invalid or communication is interrupted.

![Login and registration interface][image6]


![Racing enthusiast interface (1)][image7]


![Racing enthusiast interface (2)][image8]


**Developer Portal**

The developer portal shall allow developers to:

* Register, log in and manage accounts.

* Browse public sessions, drivers, teams and race results.

* Obtain and manage API credentials.

* Configure and manage subscriptions by session, driver and data category.

* Consult API documentation, including endpoints, parameters, response formats and authentication.

![Developer API management interface][image9]


### Hardware Interfaces
RacePulse uses a web/mobile client-server architecture for data acquisition and distribution rather than local sensor-based road monitoring. No dedicated hardware, phone GPS, accelerometer or gyroscope is required.

- GUI devices: Enthusiasts use computers, laptops, tablets or smartphones to display interactive maps, telemetry charts and replay timelines, and receive urgent visual or audio alerts.

- Server and API client devices: Backend services, storage and third-party systems run on standard computing devices with stable networking and structured data processing capabilities.

- Hardware extension boundary: No specialized hardware or wearables are required; standard display and computing devices are supported.
    

### Software Interfaces
RacePulse connects external sources and clients through structured software interfaces for acquisition, storage, queries and live distribution.

- OpenF1 ingestion interface: Acquire live and historical F1 data, including approximately 3.7 Hz telemetry, positions, lap/sector times, standings, pit stops, weather and race-control events; validate and normalize before persistence and distribution.

- Third-party interfaces: Provide HTTP/HTTPS REST and streaming channels such as WebSocket, exchanging structured JSON for filtered live feeds and historical retrieval.

- Frontend/backend interface: Web/mobile GUIs communicate through standard web interfaces for authentication, filters, live dashboard updates and historical replay loading.
    

### Communication Interfaces
External communications use standard Internet protocols (DNS, TCP/IP, HTTP/HTTPS and WebSocket), encryption and credential validation.

- Encrypted transport: External communications among clients, third-party systems, RacePulse and OpenF1 shall use HTTPS/TLS (TLS 1.3 or later recommended) to prevent interception and tampering.

- Request-response and streaming: Authentication, subscriptions and historical queries use HTTP/HTTPS; low-latency streams and priority alerts use persistent WebSocket connections.

- Authentication: Protected interfaces, subscription management and stream access use tokens (e.g. JWT) or API keys.

## Functional Requirements

### Requirements

#### FR1. Data Acquisition

- **[R1]** Acquire race data from OpenF1.

- **[R2]** Acquire car telemetry including speed, throttle, brake, gear and RPM.

- **[R3]** Acquire car positions on the circuit.

- **[R4]** Acquire standings, lap times and sector times.

- **[R5]** Acquire pit-stop and weather information.

- **[R6]** Acquire race events such as red flags and safety-car interventions.

#### FR2. Data Management

- **[R7]** Store all data acquired from external sources.

- **[R8]** Persist historical race data.

- **[R9]** Organize and retrieve data by race, driver and lap.

- **[R10]** Ensure historical data is available for subsequent analysis.

#### FR3. Consumer and Subscription Management

- **[R11]** Allow enthusiasts to register, log in and manage accounts through the GUI, and developers to register and obtain API credentials (API keys or tokens).

- **[R12]** Allow human and third-party consumers to create, modify and cancel subscription rules specifying data subsets, such as a driver's telemetry, circuit weather or major race-control events.

- **[R13]** Ensure consumers receive only subscribed data, avoiding redundant full-stream delivery to unrelated consumers.

#### FR4. Subscription Management

- **[R14]** Allow consumers to select data types of interest.

- **[R15]** Allow consumers to subscribe to specific races.

- **[R16]** Allow consumers to select specific cars or drivers.

- **[R17]** Distribute data according to subscriptions.

- **[R18]** Avoid sending unrequested data.

#### FR5. Real-time Data Distribution

The system shall:

- **[R19]** Deliver live race data to relevant subscribers.

- **[R20]** Continuously update information during races.

- **[R21]** Rapidly distribute important race events to subscribers.

- **[R22]** Prefer deferred processing over dropping data under high load.

#### FR6. Data Query and Analysis

The system shall:

- **[R23]** Allow users to query historical races.

- **[R24]** Allow users to query historical performance of specific drivers.

- **[R25]** Allow users to query data for specific laps.

- **[R26]** Allow users to compare lap times across races.

- **[R27]** Allow users to query weather at a specific race time.

- **[R28]** Support telemetry analysis for selected laps.

#### FR7. User and API Interaction

The system shall:

- **[R29]** Provide a GUI for human users.

- **[R30]** Provide an API for third-party systems.

- **[R31]** Support different consumer types in obtaining the data they need.

### Requirement Mapping Matrix

* *Mapping rationale*

| ID | Functional requirements / PR | Domain assumptions (D) | High-level goals (G) |
| :---- | :---- | :---- | :---- |
| **R1** | [R1], [R2], [R3], [R4], [R5], [R6], [R7], [R8], [R22], \[PR5\], \[PR6\], \[PR7\]  | D1, D2, D3, D4, D5, D6  | **\[G1\] Live race data acquisition and persistence**  |
|  | [R11], [R12], [R13], [R14], [R15], [R16], [R17], [R18], [R19], [R20], [R21], [R29], [R30], [R31], \[PR1\], \[PR2\], \[PR3\]  | D1, D2, D3, D4, D5, D6, D7, D8, D9, D10  | **\[G2\] On-demand subscriptions for heterogeneous consumers**  |
|   | [R8], [R9], [R10], [R23], [R24], [R25], [R26], [R27], [R28], [R29], [R30], [R31], \[PR4\], \[PR5\]  | D2, D3, D4, D6, D7, D9, D10   | **\[G3\] Historical queries and replay**  |
|  | [R22], [R29], [R30], [R31], \[PR1\], \[PR6\], \[PR7\], \[PR8\]  | D1, D2, D6, D7, D8, D11  | **\[G4\] Concurrency, availability and extensibility**  |

### Use Case Diagram

![Use case diagram][image10]


### Use Cases

#### [UC1] Consumer Registration

| Actors | Racing enthusiasts, third-party developers |
| :---- | :---- |
| **Entry Condition** | The consumer has opened the registration page through the GUI or developer portal. |
| **Event Flow** | a) Select personal or developer account. b) Enter required registration information and submit. c) The system validates information and checks for existing accounts. d) The system creates the account. e) For developers, it generates API credentials and provides them through the portal. f) The system confirms successful registration. |
| **Exit Condition** | The account is created; developers also receive API credentials. |
| **Exceptions** | a) Required information is missing. c) Information is invalid or the account exists. d) Account creation fails. e) Credential generation fails and the developer is notified. |

![Interaction diagram (UC1)][image11]


#### [UC2] Consumer Authentication — Authenticate with GUI username/password or API key/token to access restricted resources.

![Interaction diagram (UC2)][image12]


#### [UC3] Profile and Account Deletion — Update profile settings or permanently delete the account, revoke subscriptions and erase personal data while preserving official race data.

| Actors | Registered Consumer |
| :---- | :---- |
| Entry Condition | The consumer is authenticated (\[UC2\]) and has opened the profile management section. |
| Event Flow | 1\.     The consumer submits updated profile settings, or initiates permanent account deletion by providing confirmation credentials. 2\.     The system validates the submitted profile fields or verifies the deletion credentials. 3\.     The system saves the updated profile settings, or revokes all active subscriptions (\[UC5\]) and erases the consumer's personal profile data while retaining official racing datasets. 4\.     The system confirms the profile update, or terminates the active session and redirects the consumer to the public home page. |
| Exit Condition | The consumer's profile is updated, or the account and personal data are permanently deleted. |
| Exceptions | 1\.     The consumer cancels the operation or leaves mandatory fields empty; the system aborts without making changes. 2\.     The system detects invalid or duplicate profile fields, or rejects mismatched deletion credentials, displaying an error message. 3\.     The system encounters a storage failure during the update or deletion, rolls back the operation, and notifies the consumer. |

![Interaction diagram (UC3)][image13]


#### [UC4] Configure Data Subscription — Specify session, driver, telemetry, weather or race-control filters to avoid redundant full-stream delivery.

| Actors | Racing enthusiasts, third-party applications |
| :---- | :---- |
| **Entry Condition** | The consumer is authenticated and can access subscription configuration via GUI or API. |
| **Event Flow** | a) Request available sessions and data categories. b) The system returns options. c) Select sessions, drivers, telemetry metrics, weather or race-control events. d) Submit configuration. e) The system validates parameters. f) Save and activate the subscription. g) Confirm success and deliver only matching information. |
| **Exit Condition** | The configuration is saved and active; subsequent delivery follows the filters. |
| **Exceptions** | a) No available sessions or categories. b) Invalid or unsupported parameters. c) Saving or activation fails. |

![Interaction diagram (UC4)][image14]


#### [UC5] Update / Cancel Subscription — Modify filters before or during a race, or cancel unwanted streams.

![Interaction diagram (UC5)][image15]


#### [UC6] Ingest Live Session Data — Continuously acquire high-frequency telemetry/positions and low-frequency events/weather from OpenF1.

| Event Flow | 1\.     The system establishes an authenticated live connection with OpenF1 at the scheduled session start. 2\.     OpenF1 continuously transmits live telemetry, circuit positions, lap and sector times, intervals, pit stops, weather conditions, and race-control packets. 3\.     The system receives each incoming packet, attaches a local reception timestamp, and validates its schema. |
| :---- | :---- |
| Exit Condition | The system has ingested and validated the live racing session data stream. |
| Exceptions | 1\.     The system fails to connect or authenticate with OpenF1, logs the error, and retries with exponential backoff. 2\.     OpenF1 becomes unreachable mid-session; the system logs the outage, notifies affected subscribers, and attempts reconnection. 3\.     The system receives a malformed packet from OpenF1, logs the error, and discards the packet without halting ingestion. |

![Interaction diagram (UC6)][image16]


#### [UC7] Persist F1 Session Data — Validate, clean and retain data for at least five years, reconnect or buffer during failures and peaks.

| Actors | OpenF1 (external data provider) |
| :---- | :---- |
| **Entry Condition** | RacePulse has started acquiring data for an F1 session. |
| **Event Flow** | a) Acquire data from OpenF1. b) Validate format, completeness and consistency. c) Process data, identify duplicates and associate records with sessions, drivers, laps and timestamps where applicable. d) Persist processed data while retaining raw information. e) Make stored data available for retrieval, replay and analysis. f) Retain detailed data for at least five years. |
| **Exit Condition** | Acquired data is persisted and available for retrieval and analysis. |
| **Exceptions** | a) OpenF1 disconnects; reconnect and recover missing data where possible. b) Incomplete or invalid data is retained and flagged for processing. d) Buffer incoming data when load exceeds capacity. d) If storage is unavailable, retain pending data and retry. |

![Interaction diagram (UC7)][image17]


#### [UC8] Receive Real-Time Race Feed — Match live data to subscriptions and deliver at least 95% within two seconds.

![Interaction diagram (UC8)][image18]


#### [UC9] Receive Urgent Race-Control Alerts — Prioritize critical events such as red flags and safety cars and deliver alerts within one second.

| Actors | Registered Consumer, OpenF1 |
| :---- | :---- |
| Entry Condition | A racing session is active, and the consumer is authenticated (\[UC2\]), connected, and subscribed (\[UC4\]) to race-control events. |
| Event Flow | 1\.     OpenF1 emits a race-control event, which the system ingests and classifies as critical (red flag or safety-car announcement). 2\.     The system assigns highest dispatch priority to the alert and filters active subscriptions to identify subscribed consumers for that session. 3\.     The system pushes the urgent alert immediately to each matching consumer via their active GUI or API channel. 4\.     The consumer receives and displays or processes the urgent alert in real time. |
| Exit Condition | All matching active consumers have received the urgent race-control alert. |
| Exceptions | 1\.     OpenF1 emits a malformed or non-critical race-control event, and the system discards it or routes it via standard live distribution (\[UC8\]). 2\.     The system finds no connected consumer subscribed to race-control events for that session and persists the event without sending alerts. 3\.     The consumer's client disconnects or stalls during dispatch, and the system isolates that session without delaying delivery to other consumers. |

![Interaction diagram (UC9)][image19]


#### [UC10] View Live Interactive Race Map — View positions, lap times, standings and gaps through the GUI.

| Actors | Racing enthusiasts |
| :---- | :---- |
| **Entry Condition** | The user has accessed the GUI and a live session is available. |
| **Event Flow** | a) Select a live session. b) Retrieve its latest information. c) Display an interactive circuit map with approximate positions, lap times, standings and gaps. d) Continuously update as new data arrives. e) Select a car or driver for details. f) Display requested details and continue updating. |
| **Exit Condition** | The user leaves the live visualization and related updates stop. |
| **Exceptions** | a) No live session. b) Live information temporarily unavailable. d) Stream interrupted; notify the user that information may be stale. e) Selected car or driver details unavailable. |

![Interaction diagram (UC10)][image20]


#### [UC11] Consume Live Telemetry Stream — External systems consume selected drivers' high-frequency speed, throttle, brake, gear, RPM and pit-stop events through streaming or polling APIs.

![Interaction diagram (UC11)][image21]


#### [UC12] Query Historical Race Data — Query five years of data by season, meeting, driver, lap or time range via GUI/API; first results within three seconds for regular queries.

| Actors | Registered Consumer |
| :---- | :---- |
| Entry Condition | The consumer is authenticated (\[UC2\]) and has accessed the historical query GUI or API. |
| Event Flow | 1\.     The consumer enters filter criteria (season/session, driver, car, lap range, time interval, or data type) and submits the historical query. 2\.     The system validates the parameters and verifies that the requested timeframe falls within the 5-year retention window. 3\.     The system retrieves matching records from persistent storage and returns the initial batch of results to the consumer. 4\.     The consumer inspects the historical results in the GUI or parses the structured payload via the API. |
| Exit Condition | The system has delivered the requested historical dataset to the consumer. |
| Exceptions | 1\.     The consumer omits mandatory query parameters or cancels the request before submission, and the system does not execute the query. 2\.     The system detects invalid parameters or a timeframe exceeding the 5-year retention period, and rejects the request with a validation error. 3\.     The system finds no historical records matching the filter criteria, returns an empty result set, and notifies the consumer. |

![Interaction diagram (UC12)][image22]


#### [UC13] Replay Past Race Session — Replay trajectories, gaps, pit stops and race-control events through GUI timeline controls.

| Actors | Racing enthusiasts |
| :---- | :---- |
| **Entry Condition** | The user has accessed the GUI and historical race data is available. |
| **Event Flow** | a) Open historical sessions. b) The system lists available sessions. c) Select a session. d) Retrieve data and initialize replay. e) Display map, historical positions, lap times, standings, gaps, pit stops and race-control events. f) Start replay and use play, pause, seek or speed controls. g) Update visualization according to selected time and speed. h) End replay or leave the page. |
| **Exit Condition** | Replay ends or the user leaves, terminating playback. |
| **Exceptions** | b) No historical sessions. d) Data unavailable or incomplete. f) Selected time outside replay range. g) Required data cannot be retrieved; pause and notify the user. |

![Interaction diagram (UC13)][image23]


#### [UC14] Extract Multi-Race and Telemetry Analytics — External systems retrieve standings evolution, lap comparisons, weather at specific times and detailed selected-lap telemetry across races through historical APIs.

![Interaction diagram (UC14)][image24]


### Mapping on Use Cases

*To be completed and verified by the group.*

## Performance Requirements

* **[PR1] Concurrent connections:** Initially support at least 10,000 simultaneous GUI users and up to 100 concurrent third-party API systems.

* **[PR2] Regular live delivery latency:** Under normal conditions deliver at least 95% of live data to subscribers within two seconds of receipt from the external source.

* **[PR3] Critical event latency:** Under normal conditions deliver critical race-control events such as red flags and safety cars to subscribers within one second of receipt.

* **[PR4] Historical query response:** Return first results within three seconds for regular race, driver or lap queries, excluding complex bulk telemetry analysis.

* **[PR5] Historical retention:** Retain detailed historical data for at least five years and keep it retrievable.

* **[PR6] Peak load and loss prevention:** Avoid uncontrolled loss of received race data during workload spikes; buffer or queue temporarily instead of silently dropping expected data.

* **[PR7] Availability and fault isolation:** Core live distribution services shall achieve at least 99.9% availability during active F1 sessions; a single consumer's disconnection or failure shall not affect others.

* **[PR8] Scalability and evolution:** Support tenfold initial concurrency (100,000 users and 1,000 external systems) without core redesign, and integrate new sources, analytics and motorsports beyond F1.

## Design Constraints

* **Standards Compliance**
  Follow privacy rules for data minimization and personal data deletion, using standard HTTP/HTTPS, JSON and WebSocket protocols.
  DC1 RacePulse shall comply with applicable data protection and privacy laws, including GDPR where applicable.
  DC2 RacePulse shall follow OpenF1 interface specifications and data formats.
  DC3 Communication with consumers shall use documented standardized protocols.
  DC4 RacePulse shall comply with applicable external provider terms and licenses.

* **Hardware Limitations**
  DC5 No specific hardware configuration is mandated. The design shall account for computing, storage and networking resources required by high-frequency data, concurrent consumers and persistence; select resources according to expected workloads and performance requirements.

* **Other Constraints**
  **DC6 External Data Source Constraint**
  Use OpenF1 as the external F1 data provider and accommodate its formats, access mechanisms and update rates.
  **DC7 External Data Access Constraint**
  Account for OpenF1 access conditions, including free historical access and paid live access.
  **DC8 Distributed Architecture Constraint**
  Design RacePulse as a distributed platform acquiring, storing and distributing race information to different consumer types.
  **DC9 Interface Constraint**
  Both GUI and API are system components. Support both interaction mechanisms without requiring every information type on both interfaces.
  **DC10 Data Persistence Constraint**
  Include persistent storage so all acquired race data is available for retrieval and analysis.
  **DC11 Consumer Isolation Constraint**
  A single consumer failure shall not affect live service availability for others.
  **DC12 Extensibility Constraint**
  Avoid unnecessary dependencies on specific providers, client applications and F1-specific assumptions to integrate new sources, consumers, devices and motorsports.
  **DC13 Architectural Scalability Constraint**
  Support tenfold initial concurrent consumer growth without fundamental redesign.

## Software System Attributes

* **Reliability and Availability**
  Achieve at least 99.9% live availability during races; isolate consumer failures, buffer peaks and deliver in order without silent loss, and retain history for at least five years.

* **Security, Maintainability and Portability**
  Protect credentials, tokens and sensitive data in transit and storage; decouple acquisition, cleaning, filtering and query modules to support tenfold growth, new sources, analytics and motorsports.

# Formal Analysis Using Alloy

## Modeling objectives

The Alloy 6.2 temporal model represents consumers, credentials, sessions, subscription filters, data packets, a backpressure queue and historical records. It focuses on authorized delivery, critical-event routing, subscription lifecycle and historical retention.

## Domain rules and assertions

- **NoUnrequestedDataDelivery**: Delivered packets match an active subscription.

- **DeletedAccountReceivesNoLiveFeed**: Deleted consumers receive no live feed.

- **PausedOrCancelledSubBlocksDelivery**: Consumers without active subscriptions receive no live feed.

- **CriticalAlertsProperlyRouted**: Critical packets are race-control events and satisfy delivery eligibility.

- **AccountDeletionPreservesHistory**: Stored records remain after account deletion.

## Six-state scenario and verification

- **State 0:** Initial state: no registered consumers or created business objects.

- **State 1:** Registration of an enthusiast and developer; a valid developer credential is issued.

- **State 2:** Both subscriptions are active; normal telemetry is delivered and stored.

- **State 3:** A critical race-control packet is delivered to both consumers.

- **State 4:** The developer subscription is paused; the enthusiast continues receiving telemetry.

- **State 5:** The developer account is deleted, its credential invalidated and subscription cancelled; history remains.

![States 0 and 1](figures/alloy_10.png)

![State 2](figures/alloy_11.png)

![State 3](figures/alloy_12.png)

![State 4](figures/alloy_13.png)

![State 5](figures/alloy_14.png)

The six-state run returned Instance found. Individual assertion-check results have not been supplied and must be recorded after execution. Bounded analysis does not prove unbounded correctness or quantitative latency, throughput, retention duration or availability. Several assertions follow directly from the model facts; they do not independently establish implementation correctness.

## Alloy code specification

```alloy
module RacePulseFinal

abstract sig Role {}
one sig EnthusiastRole, DeveloperRole extends Role {}
abstract sig DataType {}
one sig Telemetry, Location, LapTiming, Standing, PitStop, Weather, RaceControlEvent extends DataType {}
abstract sig SubscriptionState {}
one sig Active, Paused, Cancelled extends SubscriptionState {}

sig Session { var isLive: one Int }
sig Driver {}
sig Consumer { role: one Role, var delivered: set DataPacket }
var sig RegisteredConsumer, DeletedConsumer in Consumer {}
sig FilterRule { targetSession: lone Session, drivers: set Driver, dataTypes: some DataType }
sig Subscription { owner: one Consumer, filter: one FilterRule, var status: lone SubscriptionState }
var sig CreatedSubscription in Subscription {}
var sig VisibleFilter in FilterRule {}
sig Credential { owner: one Consumer }
var sig ValidCredential in Credential {}
sig DataPacket { packetId: one Int, session: one Session, driver: lone Driver, dtype: one DataType, isCritical: one Int }
var sig IngestedPacket in DataPacket {}
sig HistoricalRecord { packet: one DataPacket }
var sig Stored in HistoricalRecord {}
sig BackpressureQueue { var queuedPackets: set DataPacket }

fact DomainRules {
  all p: DataPacket | p.isCritical in 0 + 1
  all p: DataPacket | p.isCritical = 1 implies p.dtype = RaceControlEvent
  all disj p,q: DataPacket | p.packetId != q.packetId
  all disj r,t: HistoricalRecord | r.packet != t.packet
  all cr: Credential | cr.owner.role = DeveloperRole
  always {
    no RegisteredConsumer & DeletedConsumer
    all s: Session | s.isLive in 0 + 1
    VisibleFilter = CreatedSubscription.filter
    ValidCredential.owner in RegisteredConsumer
    Stored.packet in IngestedPacket
    all q: BackpressureQueue | q.queuedPackets in IngestedPacket
    all sub: Subscription | {
      (sub in CreatedSubscription) iff (one sub.status)
      sub in CreatedSubscription implies sub.owner in RegisteredConsumer + DeletedConsumer
      sub.owner in DeletedConsumer and sub in CreatedSubscription implies sub.status = Cancelled
    }
  }
}

fact Lifecycle {
  always {
    DeletedConsumer in DeletedConsumer'
    RegisteredConsumer in RegisteredConsumer' + DeletedConsumer'
    DeletedConsumer' - DeletedConsumer in RegisteredConsumer
    CreatedSubscription in CreatedSubscription'
    IngestedPacket in IngestedPacket'
    Stored in Stored'
    all sub: Subscription | {
      sub.status = Active implies sub.status' in Active + Paused + Cancelled
      sub.status = Paused implies sub.status' in Paused + Active + Cancelled
      sub.status = Cancelled implies sub.status' = Cancelled
      no sub.status implies (no sub.status' or sub.status' = Active)
    }
  }
}

pred matchesFilter[f: FilterRule, p: DataPacket] {
  no f.targetSession or f.targetSession = p.session
  p.dtype in f.dataTypes
  no f.drivers or p.driver in f.drivers and some p.driver
}
pred canReceiveLive[c: Consumer, p: DataPacket] {
  c in RegisteredConsumer
  p in IngestedPacket
  p.session.isLive = 1
  some sub: CreatedSubscription | sub.owner = c and sub.status = Active and matchesFilter[sub.filter,p]
}
fact DeliveryPolicy {
  always (all c: Consumer, p: c.delivered | canReceiveLive[c,p])
}

assert NoUnrequestedDataDelivery {
  always (all c: Consumer, p: c.delivered | some sub: CreatedSubscription | sub.owner = c and sub.status = Active and matchesFilter[sub.filter,p])
}
assert DeletedAccountReceivesNoLiveFeed {
  always (all c: DeletedConsumer | no c.delivered)
}
assert PausedOrCancelledSubBlocksDelivery {
  always (all c: Consumer | (no sub: CreatedSubscription | sub.owner = c and sub.status = Active) implies no c.delivered)
}
assert CriticalAlertsProperlyRouted {
  always (all c: Consumer, p: c.delivered | p.isCritical = 1 implies (p.dtype = RaceControlEvent and canReceiveLive[c,p]))
}
assert AccountDeletionPreservesHistory {
  always (some (DeletedConsumer' - DeletedConsumer) implies Stored in Stored')
}

// Static identities are bound once, then reused in every state.
pred RacePulseLifecycleScenario {
  some disj fan, dev: Consumer, disj sf, sd: Subscription,
       disj normal, urgent: DataPacket, rec: HistoricalRecord, cr: Credential | {
    fan.role = EnthusiastRole
    dev.role = DeveloperRole
    sf.owner = fan
    sd.owner = dev
    sf.filter != sd.filter
    cr.owner = dev
    normal.dtype = Telemetry
    normal.isCritical = 0
    urgent.dtype = RaceControlEvent
    urgent.isCritical = 1
    normal.session = urgent.session
    rec.packet = normal
    matchesFilter[sf.filter,normal]
    matchesFilter[sd.filter,normal]
    matchesFilter[sf.filter,urgent]
    matchesFilter[sd.filter,urgent]
    always normal.session.isLive = 1

    // State 0: no registered consumers or created business objects.
    no RegisteredConsumer
    no DeletedConsumer
    no ValidCredential
    no CreatedSubscription
    no IngestedPacket
    no Stored
    no delivered

    after {
      // State 1: registration and credential issuance.
      RegisteredConsumer = fan + dev
      no DeletedConsumer
      ValidCredential = cr
      no CreatedSubscription
      no IngestedPacket
      no Stored
      no delivered
      after {
        // State 2: subscription activation and telemetry persistence.
        RegisteredConsumer = fan + dev
        no DeletedConsumer
        ValidCredential = cr
        CreatedSubscription = sf + sd
        sf.status = Active
        sd.status = Active
        IngestedPacket = normal
        Stored = rec
        fan.delivered = normal
        dev.delivered = normal
        after {
          // State 3: critical event delivery.
          RegisteredConsumer = fan + dev
          no DeletedConsumer
          ValidCredential = cr
          CreatedSubscription = sf + sd
          sf.status = Active
          sd.status = Active
          IngestedPacket = normal + urgent
          Stored = rec
          fan.delivered = urgent
          dev.delivered = urgent
          after {
            // State 4: developer pauses subscription.
            RegisteredConsumer = fan + dev
            no DeletedConsumer
            ValidCredential = cr
            CreatedSubscription = sf + sd
            sf.status = Active
            sd.status = Paused
            IngestedPacket = normal + urgent
            Stored = rec
            fan.delivered = normal
            no dev.delivered
            after {
              // State 5 and thereafter: account deletion and retention.
              always {
                RegisteredConsumer = fan
                DeletedConsumer = dev
                no ValidCredential
                CreatedSubscription = sf + sd
                sf.status = Active
                sd.status = Cancelled
                IngestedPacket = normal + urgent
                Stored = rec
                no delivered
              }
            }
          }
        }
      }
    }
  }
}

run RacePulseLifecycleScenario for 7 but 6..6 steps,
  exactly 2 Consumer, exactly 2 Subscription, exactly 2 FilterRule,
  exactly 1 Credential, exactly 1 Session, exactly 1 Driver,
  exactly 2 DataPacket, exactly 1 HistoricalRecord, exactly 0 BackpressureQueue

check NoUnrequestedDataDelivery for 4 but 7 DataType, 5 steps
check DeletedAccountReceivesNoLiveFeed for 4 but 7 DataType, 5 steps
check PausedOrCancelledSubBlocksDelivery for 4 but 7 DataType, 5 steps
check CriticalAlertsProperlyRouted for 4 but 7 DataType, 5 steps
check AccountDeletionPreservesHistory for 4 but 7 DataType, 5 steps

```

# EFFORT SPENT

| Group member | Hours |
| --- | ---: |
| Member 1 | TBD |
| Member 2 | TBD |
| Member 3 | TBD |

# REFERENCES

- Assignment RDD AY 2026–2027 (course specification).

- OpenF1 documentation: https://openf1.org/

- Alloy documentation: https://alloytools.org/

## Use of Generative AI

ChatGPT was provided with the RASD draft and course assignment to review structure and normalize Markdown formatting. The output is a revised draft and a review checklist. Group members must verify the changes and document any other AI usage, inputs, outputs, and validation before submission.

[image1]: figures/image1.png

[image2]: figures/image2.png

[image3]: figures/image3.png

[image4]: figures/image4.png

[image5]: figures/image5.png

[image6]: figures/image6.png

[image7]: figures/image7.png

[image8]: figures/image8.png

[image9]: figures/image9.png

[image10]: figures/image10.png

[image11]: figures/image11.png

[image12]: figures/image12.png

[image13]: figures/image13.png

[image14]: figures/image14.png

[image15]: figures/image15.png

[image16]: figures/image16.png

[image17]: figures/image17.png

[image18]: figures/image18.png

[image19]: figures/image19.png

[image20]: figures/image20.png

[image21]: figures/image21.png

[image22]: figures/image22.png

[image23]: figures/image23.png

[image24]: figures/image24.png