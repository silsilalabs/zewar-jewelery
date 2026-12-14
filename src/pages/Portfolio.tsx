import { formatGrams, formatMoney, portfolio } from "../gold.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import { Gain, Money } from "../ui.tsx";
import { RatesStrip } from "./RatesStrip.tsx";

export function PortfolioPage({
  pieces,
  rates,
}: {
  pieces: PiecesState;
  rates: RatesState;
}) {
  const list = pieces.pieces;
  return (
    <main className="wrap content">
      <p className="eyebrow">Portfolio</p>
      <h1 id="page-title" tabIndex={-1}>
        Your gold
      </h1>
      {pieces.error && <p role="alert">{pieces.error}</p>}
      {list === null ? (
        <p role="status">Loading your pieces…</p>
      ) : list.length === 0 ? (
        <section className="panel empty" aria-labelledby="empty-title">
          <div className="panel-body">
            <h2 id="empty-title">Add your first piece</h2>
            <p>
              Enter a piece's karat, gold weight and what you paid, and Zewar
              shows what it's worth at today's rate. Everything stays on this
              device.
            </p>
            <a className="primary" href="#/pieces/new">
              Add a piece
            </a>
          </div>
        </section>
      ) : rates.rates ? (
        <Summary pieces={pieces} rates={rates} />
      ) : (
        <p className="muted">
          Your pieces are saved. Values show once a gold rate is known.
        </p>
      )}
      <RatesStrip rates={rates} />
    </main>
  );
}

function Summary({
  pieces,
  rates,
}: {
  pieces: PiecesState;
  rates: RatesState;
}) {
  const p = portfolio(pieces.pieces ?? [], rates.rates!);
  const spot = rates.rates!.spotFilsPerFineGram;
  return (
    <>
      <section className="panel" aria-labelledby="worth-title">
        <div className="panel-body">
          <h2 id="worth-title" className="sr-only">
            Worth today
          </h2>
          <div className="stats">
            <div className="stat hero">
              <span className="stat-label">Worth today</span>
              <span className="stat-value">
                <Money fils={p.value} />
              </span>
              <Gain fils={p.gain} ratio={p.gainRatio} />
            </div>
            <div className="stat">
              <span className="stat-label">You paid</span>
              <span className="stat-value">
                <Money fils={p.cost} />
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Fine gold</span>
              <span className="stat-value">
                {formatGrams(Math.round(p.fineGrams * 1000))}
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Pieces</span>
              <span className="stat-value">{p.count}</span>
            </div>
          </div>
          {p.unpriced > 0 && (
            <p className="small warning-text">
              {p.unpriced} {p.unpriced === 1 ? "piece isn't" : "pieces aren't"}{" "}
              counted here because there's no{" "}
              {p.missingKarats.map((k) => `${k}K`).join(" or ")} rate yet.{" "}
              <a href="#/rates">Add your jeweller's rate</a> or refresh the live
              price.
            </p>
          )}
          {p.breakEvenSpot !== null && spot !== null && p.unpriced === 0 && (
            <p className="small muted">
              Your gold covers what you paid once fine gold reaches{" "}
              {formatMoney(p.breakEvenSpot)} a gram. Today it is{" "}
              {formatMoney(spot)}.
            </p>
          )}
          {p.makingCharges > 0 && (
            <p className="small muted">
              {formatMoney(p.makingCharges)} of what you paid was making
              charges, which jewellers don't usually buy back.
            </p>
          )}
        </div>
      </section>
      {p.byKarat.length > 0 && (
        <section className="panel" aria-labelledby="karat-title">
          <div className="panel-heading">
            <h2 id="karat-title">By karat</h2>
            <a href="#/pieces">All pieces</a>
          </div>
          <div className="panel-bleed">
            <table>
              <thead>
                <tr>
                  <th scope="col">Karat</th>
                  <th scope="col">Pieces</th>
                  <th scope="col">Gold weight</th>
                  <th scope="col">Worth</th>
                </tr>
              </thead>
              <tbody>
                {p.byKarat.map((k) => (
                  <tr key={k.karat}>
                    <th scope="row">{k.karat}K</th>
                    <td>{k.count}</td>
                    <td>{formatGrams(k.weightMg)}</td>
                    <td>
                      {k.value === null ? (
                        <span className="muted">No rate yet</span>
                      ) : (
                        <Money fils={k.value} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {p.realized.count > 0 && (
        <section className="panel" aria-labelledby="sold-title">
          <div className="panel-body">
            <h2 id="sold-title">Sold</h2>
            <p>
              {p.realized.count} {p.realized.count === 1 ? "piece" : "pieces"}{" "}
              sold for <Money fils={p.realized.proceeds} /> against{" "}
              <Money fils={p.realized.cost} /> paid:{" "}
              <Gain fils={p.realized.gain} ratio={null} />.
            </p>
          </div>
        </section>
      )}
    </>
  );
}
