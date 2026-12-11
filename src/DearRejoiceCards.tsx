import { useState } from "react";
import { ArrowLeft, ArrowRight, Heart } from "lucide-react";
import { useReducedMotion } from "motion/react";
import "./dear-rejoice.css";

interface Props {
  paragraphs: string[];
  read: boolean;
  onFinish: () => void;
}

export default function DearRejoiceCards({ paragraphs, read, onFinish }: Props) {
  const pages = paragraphs.length ? paragraphs : ["Your letter will be here."];
  const reducedMotion = useReducedMotion();
  const [page, setPage] = useState(0);
  const [turn, setTurn] = useState<number | null>(null);
  const front = turn ?? page;
  const faces = turn !== null ? [page, front] : [page];

  function turnCard(next: number) {
    if (turn !== null || next < 0 || next >= pages.length) return;
    if (reducedMotion) {
      setPage(next);
      return;
    }
    setTurn(next);
  }

  function finishTurn() {
    if (turn === null) return;
    setPage(turn);
    setTurn(null);
  }

  function nextCard() {
    if (turn !== null) return;
    if (page === pages.length - 1) onFinish();
    else turnCard(page + 1);
  }

  return (
    <div className="dear-cards">
      <div className="dear-cards__stack" data-turn={front < page ? "previous" : undefined}>
        <div className="dear-cards__back dear-cards__back--bottom" aria-hidden="true" />
        <div className="dear-cards__back dear-cards__back--top" aria-hidden="true" />
        {faces.map((index) => {
          const outgoing = turn !== null && index === page;
          return (
            <article
              className="dear-cards__face"
              key={index}
              aria-hidden={outgoing || undefined}
              data-card-state={turn === null ? undefined : outgoing ? "outgoing" : "incoming"}
              onAnimationEnd={outgoing ? finishTurn : undefined}
            >
              <span className="dear-cards__corner dear-cards__corner--top" aria-hidden="true">♥</span>
              <h2><span>Dear </span>Rejoice</h2>
              <p className="dear-cards__message">{pages[index]}</p>
              <div className="dear-cards__seal" aria-hidden="true"><span>♥</span></div>
              <span className="dear-cards__corner dear-cards__corner--bottom" aria-hidden="true">♥</span>
            </article>
          );
        })}
      </div>
      <nav className="dear-cards__controls" aria-label="Letter cards">
        <button
          type="button"
          className="dear-cards__previous"
          aria-label="Previous card"
          aria-disabled={page === 0 || turn !== null}
          onClick={() => turnCard(page - 1)}
        >
          <ArrowLeft size={17} /><span>Previous</span>
        </button>
        <span className="dear-cards__count" aria-live="polite" aria-atomic="true">
          <span aria-hidden="true">{front + 1} / {pages.length}</span>
          <span className="sr-only">Card {front + 1} of {pages.length}</span>
        </span>
        <button type="button" className="dear-cards__next" aria-disabled={turn !== null} onClick={nextCard}>
          {front === pages.length - 1
            ? <><Heart size={16} />{read ? "Read with love" : "Keep it in my heart"}</>
            : <>Next card<ArrowRight size={17} /></>}
        </button>
      </nav>
    </div>
  );
}
