import { useEffect, useState } from "react";
import { useQueue } from "../context/QueueContext";

const AVERAGE_WAIT_DISPLAY_MINUTES = 15;

export function meta() {
  return [{ title: "Public Queue Display | Queueless" }];
}

function displayTokenNumber(tokenNumber: string): string {
  const sequenceNumber = tokenNumber.slice(tokenNumber.lastIndexOf("-") + 1);
  return sequenceNumber || tokenNumber;
}

export default function PublicQueueDisplay() {
  const {
    publicApiStatus,
    publicQueueSnapshot,
    apiError,
    refreshPublicQueue,
  } = useQueue();
  const [currentTime, setCurrentTime] = useState<Date | null>(null);

  useEffect(() => {
    void refreshPublicQueue();
    const intervalId = window.setInterval(() => {
      void refreshPublicQueue();
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [refreshPublicQueue]);

  useEffect(() => {
    setCurrentTime(new Date());
    const intervalId = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const hasLiveData = publicApiStatus === "connected" && publicQueueSnapshot !== null;
  const servingToken = hasLiveData ? publicQueueSnapshot.currentlyServing : null;
  const waitingTokens = hasLiveData
    ? publicQueueSnapshot.upcomingTokens
        .filter((token) => token.status === "waiting")
        .slice(0, 5)
    : [];
  const tokenShownAsServing = servingToken ?? waitingTokens[0] ?? null;
  const waitingCount = hasLiveData ? publicQueueSnapshot.waitingCount : null;
  const servedToday = hasLiveData ? publicQueueSnapshot.servedToday : null;
  const formattedDateTime = currentTime
    ? `${currentTime.toLocaleDateString([], {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })} · ${currentTime.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })}`
    : "";

  const metrics = [
    { label: "WAITING", value: waitingCount === null ? "—" : String(waitingCount) },
    {
      label: "AVG. WAITING TIME",
      value: `${AVERAGE_WAIT_DISPLAY_MINUTES} min`,
    },
    { label: "SERVED TODAY", value: servedToday === null ? "—" : String(servedToday) },
  ];

  return (
    <main className="public-display">
      <header className="display-header">
        <strong className="display-brand">Queueless</strong>
        <div className="display-clock">
          <time dateTime={currentTime?.toISOString()}>{formattedDateTime}</time>
        </div>
      </header>

      <div className="display-main">
        <section
          className="serving-card"
          aria-label={tokenShownAsServing ? "Now serving" : "Queue status"}
        >
          <h2>NOW SERVING</h2>
          {tokenShownAsServing ? (
            <>
              <strong className="serving-number">
                {displayTokenNumber(tokenShownAsServing.tokenNumber)}
              </strong>
              <div className="serving-divider" />
              <p className="serving-detail">Please proceed to Counter 1</p>
              <p className="serving-name">{tokenShownAsServing.visitorName}</p>
            </>
          ) : (
            <p className="display-empty-state">
              {hasLiveData ? "No tokens are currently waiting" : "Live queue data is unavailable"}
            </p>
          )}
        </section>

        <section className="next-card" aria-labelledby="next-queue-title">
          <h2 id="next-queue-title">NEXT IN QUEUE</h2>
          {waitingTokens.length > 0 ? (
            <ol className="next-queue-list">
              {waitingTokens.map((token, index) => (
                <li key={token.id}>
                  <span>{index + 1}</span>
                  <div className="next-queue-person">
                    <strong>{displayTokenNumber(token.tokenNumber)}</strong>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="display-empty-state">No upcoming tokens</p>
          )}
        </section>
      </div>

      <section className="display-metrics" aria-label="Queue metrics">
        {metrics.map(({ label, value }) => (
          <div className="metric-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </section>
      {publicApiStatus === "failed" && (
        <p className="display-api-error" role="status">
          Live queue data is unavailable. {apiError}
        </p>
      )}
    </main>
  );
}
