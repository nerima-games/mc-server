------------------------------ MODULE Realm ------------------------------
EXTENDS Naturals, Integers, FiniteSets, Sequences, TLC

CONSTANTS RealmCount, MaxMoves, MaxCrashes, BreakLoss, BreakOne, BreakLatest, BreakRollback
Realms == 1..RealmCount
Empty == -1
Idle == -2
Maximum(s) == CHOOSE n \in s : \A m \in s : n >= m

VARIABLES live, latest, pending, writing, persisted, arrived, busy, queue, departed, disk,
          moves, crashes, running, high, restarted
vars == <<live, latest, pending, writing, persisted, arrived, busy, queue, departed, disk,
          moves, crashes, running, high, restarted>>

Init ==
  /\ live = [r \in Realms |-> IF r = 1 THEN 0 ELSE Empty]
  /\ latest = live
  /\ disk = live
  /\ pending = [r \in Realms |-> Idle]
  /\ writing = [r \in Realms |-> Idle]
  /\ persisted = [r \in Realms |-> FALSE]
  /\ arrived = [r \in Realms |-> Idle]
  /\ busy = [r \in Realms |-> FALSE]
  /\ queue = <<>>
  /\ departed = [r \in Realms |-> Empty]
  /\ moves = 0 /\ crashes = 0 /\ running = TRUE
  /\ high = 0 /\ restarted = FALSE

Move(from, to) ==
  /\ running /\ moves < MaxMoves /\ from # to
  /\ live[from] >= 0 /\ live[to] = Empty
  /\ live' = [live EXCEPT ![to] = live[from] + 1, ![from] = Empty]
  /\ moves' = moves + 1
  /\ restarted' = FALSE
  /\ UNCHANGED <<latest, pending, writing, persisted, arrived, busy, queue, departed, disk, crashes, running, high>>

Request(r) ==
  /\ running
  /\ LET d == IF live[r] >= 0 THEN Empty
              ELSE IF latest[r] >= 0 THEN latest[r] ELSE departed[r]
         retained == IF BreakLoss THEN Empty ELSE d
         value == IF live[r] >= 0 THEN live[r] ELSE retained
     IN /\ latest' = [latest EXCEPT ![r] = live[r]]
        /\ departed' = [departed EXCEPT ![r] = retained]
        /\ pending' = [pending EXCEPT ![r] = IF busy[r] THEN value ELSE Idle]
        /\ writing' = [writing EXCEPT ![r] = IF busy[r] THEN @ ELSE value]
        /\ busy' = [busy EXCEPT ![r] = TRUE]
  /\ UNCHANGED <<live, persisted, arrived, queue, disk, moves, crashes, running, high, restarted>>

WriteStart(r) ==
  /\ running /\ Len(queue) > 0 /\ busy[r] /\ writing[r] = Idle /\ arrived[r] = Idle
  /\ Head(queue) = r + 3 \/ Head(queue) = r + 6
  /\ LET closing == Head(queue) = r + 6
     IN /\ writing' = [writing EXCEPT ![r] = pending[r]]
        /\ busy' = [busy EXCEPT ![r] = ~closing \/ pending[r] # Idle]
        /\ queue' = IF ~closing /\ pending[r] = Idle THEN Append(Tail(queue), r + 6) ELSE Tail(queue)
        /\ pending' = [pending EXCEPT ![r] = Idle]
  /\ UNCHANGED <<live, latest, persisted, arrived, departed, disk, moves, crashes, running, high, restarted>>

WriteFinish(r) ==
  /\ running /\ writing[r] # Idle /\ ~persisted[r]
  /\ disk' = [disk EXCEPT ![r] = writing[r]]
  /\ high' = IF writing[r] > high THEN writing[r] ELSE high
  /\ persisted' = [persisted EXCEPT ![r] = TRUE]
  /\ UNCHANGED <<live, latest, pending, writing, arrived, busy, queue, departed, moves, crashes, running, restarted>>

Notify(r) ==
  /\ running /\ persisted[r]
  /\ arrived' = [arrived EXCEPT ![r] = writing[r]]
  /\ writing' = [writing EXCEPT ![r] = Idle]
  /\ persisted' = [persisted EXCEPT ![r] = FALSE]
  /\ queue' = Append(queue, r)
  /\ UNCHANGED <<live, latest, pending, busy, departed, disk, moves, crashes, running, high, restarted>>

Release(r) ==
  /\ running /\ arrived[r] # Idle /\ Len(queue) > 0 /\ Head(queue) = r
  /\ LET released == {s \in Realms : s # r /\ departed[s] >= 0 /\ arrived[r] > departed[s]}
     IN /\ departed' = [s \in Realms |-> IF s \in released THEN Empty ELSE departed[s]]
        /\ pending' = [s \in Realms |-> IF s \in released /\ busy[s] THEN latest[s] ELSE pending[s]]
        /\ writing' = [s \in Realms |-> IF s \in released /\ ~busy[s] THEN latest[s] ELSE writing[s]]
        /\ busy' = [s \in Realms |-> IF s \in released THEN TRUE ELSE busy[s]]
  /\ arrived' = [arrived EXCEPT ![r] = Idle]
  /\ queue' = Append(Tail(queue), r + 3)
  /\ UNCHANGED <<live, latest, persisted, disk, moves, crashes, running, high, restarted>>

Crash ==
  /\ running /\ crashes < MaxCrashes
  /\ running' = FALSE /\ crashes' = crashes + 1 /\ restarted' = FALSE
  /\ UNCHANGED <<live, latest, pending, writing, persisted, arrived, busy, queue, departed, disk, moves, high>>

Restart ==
  /\ ~running
  /\ LET present == {r \in Realms : disk[r] >= 0}
         greatest == Maximum({disk[r] : r \in present})
         candidates == IF BreakLatest THEN present ELSE {r \in present : disk[r] = greatest}
         chosen == CHOOSE r \in candidates : \A s \in candidates : r <= s
         value == IF BreakRollback THEN 0 ELSE disk[chosen]
     IN /\ present # {}
        /\ live' = [r \in Realms |-> IF r = chosen \/ (BreakOne /\ r \in present) THEN value ELSE Empty]
  /\ latest' = live'
  /\ pending' = [r \in Realms |-> Idle]
  /\ writing' = [r \in Realms |-> Idle]
  /\ persisted' = [r \in Realms |-> FALSE]
  /\ arrived' = [r \in Realms |-> Idle]
  /\ busy' = [r \in Realms |-> FALSE]
  /\ queue' = <<>>
  /\ departed' = [r \in Realms |-> Empty]
  /\ running' = TRUE /\ restarted' = TRUE
  /\ UNCHANGED <<disk, moves, crashes, high>>

Next == \/ \E a, b \in Realms : Move(a, b)
        \/ \E r \in Realms : Request(r)
        \/ \E r \in Realms : WriteStart(r)
        \/ \E r \in Realms : WriteFinish(r)
        \/ \E r \in Realms : Notify(r)
        \/ \E r \in Realms : Release(r)
        \/ Crash
        \/ Restart
Spec == Init /\ [][Next]_vars
NeverLost == \E r \in Realms : disk[r] >= 0
OneRealm == ~restarted \/ Cardinality({r \in Realms : live[r] >= 0}) = 1
LatestWins == ~restarted \/ \A r \in Realms : live[r] >= 0 => live[r] = Maximum({disk[s] : s \in Realms})
NoRollback == ~restarted \/ \A r \in Realms : live[r] >= 0 => live[r] >= high
=============================================================================
