import { Plus } from "lucide-react";
import {
  METAL_NAMES,
  formatGrams,
  formatMoney,
  portfolio,
  purityLabel,
} from "../metals.ts";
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
    <div className="page">
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            Your metals
          </h1>
          <p>What your collection is worth today against what you paid.</p>
        </div>
        <a className="primary" href="#/pieces/new">
          <Plus size={18} aria-hidden />
          Add a piece
        </a>
      </div>
      {pieces.error && <p role="alert">{pieces.error}</p>}
      {list === null ? (
        <p role="status">Loading your pieces…</p>
      ) : list.length === 0 ? (
        <section className="panel empty" aria-labelledby="empty-title">
          <div className="panel-body">
            <h2 id="empty-title">Add your first piece</h2>
            <p>
              Enter a piece's metal, purity, weight and what you paid, and Zewar
              shows what it's worth at today's rate. It's saved in your account.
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
          Your pieces are saved. Values show once a metal price is known.
        </p>
      )}
      <RatesStrip rates={rates} />
    </div>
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
  const live = p.breakEven ? rates.rates!.spot[p.breakEven.metal] : undefined;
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
              <span className="stat-label">Pieces</span>
              <span className="stat-value">{p.count}</span>
            </div>
          </div>
          {p.unpriced > 0 && (
            <p className="small warning-text">
              {p.unpriced} {p.unpriced === 1 ? "piece isn't" : "pieces aren't"}{" "}
              counted here because there's no {p.missing.join(" or ")} rate yet.{" "}
              <a href="#/rates">Add your own rate</a> or refresh the live
              prices.
            </p>
          )}
          {p.breakEven && live && p.unpriced === 0 && (
            <p className="small muted">
              Your {METAL_NAMES[p.breakEven.metal].toLowerCase()} covers what
              you paid once the fine metal reaches{" "}
              {formatMoney(p.breakEven.filsPerFineGram)} a gram. Today it is{" "}
              {formatMoney(live)}.
            </p>
          )}
          {p.makingCharges > 0 && (
            <p className="small muted">
              {formatMoney(p.makingCharges)} of what you paid was making charges
              and premiums, which shops don't usually buy back.
            </p>
          )}
        </div>
      </section>
      {p.byMetal.length > 0 && (
        <section className="panel" aria-labelledby="metal-title">
          <div className="panel-heading">
            <h2 id="metal-title">By metal</h2>
            <a href="#/pieces">All pieces</a>
          </div>
          <div className="panel-bleed">
            <table>
              <thead>
                <tr>
                  <th scope="col">Purity</th>
                  <th scope="col">Pieces</th>
                  <th scope="col">Weight</th>
                  <th scope="col">Worth</th>
                </tr>
              </thead>
              {p.byMetal.map((m) => (
                <tbody key={m.metal}>
                  <tr className="table-group">
                    <th scope="rowgroup">{METAL_NAMES[m.metal]}</th>
                    <td>{m.count}</td>
                    <td>{formatGrams(Math.round(m.fineGrams * 1000))} fine</td>
                    <td>
                      {m.unpriced === m.count ? (
                        <span className="muted">No rate yet</span>
                      ) : (
                        <Money fils={m.value} />
                      )}
                    </td>
                  </tr>
                  {p.byStandard
                    .filter((k) => k.metal === m.metal)
                    .map((k) => (
                      <tr key={k.fineness}>
                        <th scope="row">{purityLabel(k.metal, k.fineness)}</th>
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
              ))}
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
