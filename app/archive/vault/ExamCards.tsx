"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import type { QuizCard, StudySetEntry } from "@/lib/types";
import styles from "../vault.module.css";
import { Emblem, Flourish } from "./ornaments";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Front face: card number, topic and question. */
function CardFront({ card, n, total, topic }: { card: QuizCard; n: number; total: number; topic: string }) {
  return (
    <>
      <header className={styles.cardStrip}>
        <span>No. {pad(n)}</span>
        <Emblem index={n - 1} className={styles.stripEmblem} />
      </header>
      <div className={styles.cardBody}>
        <p className={styles.cardCount}>Card {n} of {total}</p>
        <p className={styles.cardTopic}>{topic}</p>
        <p className={styles.cardQuestion}>{card.question}</p>
      </div>
    </>
  );
}

export default function ExamCards({ entry }: { entry: StudySetEntry }) {
  const cards = entry.studySet.quizCards;
  const total = cards.length;
  const topic = entry.studySet.notes.title || "Untitled";
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const setId = entry.studySet.id;
  useEffect(() => {
    setIndex(0);
    setFlipped(false);
  }, [setId]);

  if (total === 0) {
    return (
      <div className={styles.empty}>
        <h3>NO EXAM CARDS</h3>
        <p>This study set has no exam cards.</p>
      </div>
    );
  }

  const i = Math.min(index, total - 1);
  const card = cards[i];
  const box = entry.boxState[card.id]?.box;
  const prev = total >= 3 ? (i - 1 + total) % total : null;
  const next = total >= 2 ? (i + 1) % total : null;
  const hasOptions = Array.isArray(card.options) && card.options.length > 0;

  function go(to: number) {
    setIndex(((to % total) + total) % total);
    setFlipped(false);
  }

  // Arrows browse; Enter or Space on the viewer itself flips (buttons keep their own behaviour).
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(i + 1);
    } else if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
      e.preventDefault();
      setFlipped((f) => !f);
    }
  }

  return (
    <div className={styles.cardsArea}>
      <section className={styles.ornate} aria-labelledby="cards-ribbon">
        <Flourish className={`${styles.flourish} ${styles.fTl}`} />
        <Flourish className={`${styles.flourish} ${styles.fTr}`} />
        <Flourish className={`${styles.flourish} ${styles.fBl}`} />
        <Flourish className={`${styles.flourish} ${styles.fBr}`} />
        <h2 id="cards-ribbon" className={styles.ribbon}>
          <span>EXAM CARDS</span>
          <span className={styles.ribbonCount}>{total} {total === 1 ? "card" : "cards"}</span>
        </h2>

        <div
          className={styles.viewer}
          tabIndex={0}
          onKeyDown={onKeyDown}
          aria-label={`Exam card ${i + 1} of ${total}. Use the left and right arrow keys to browse, Enter or Space to flip.`}
        >
          {prev !== null && (
            <div className={`${styles.sideCard} ${styles.sideLeft}`} aria-hidden="true" onClick={() => go(prev)}>
              <article className={styles.card}>
                <CardFront card={cards[prev]} n={prev + 1} total={total} topic={topic} />
              </article>
            </div>
          )}

          <div className={styles.centerCard}>
            <div className={`${styles.flipper} ${flipped ? styles.flipped : ""}`}>
              <article className={`${styles.card} ${styles.face}`} inert={flipped} aria-label={`Card ${i + 1}, question`}>
                <CardFront card={card} n={i + 1} total={total} topic={topic} />
                <button type="button" className={styles.revealBtn} onClick={() => setFlipped(true)}>
                  REVEAL THE ANSWER
                </button>
              </article>

              <article className={`${styles.card} ${styles.face} ${styles.back}`} inert={!flipped} aria-label={`Card ${i + 1}, answer`}>
                <header className={styles.cardStrip}>
                  <span>No. {pad(i + 1)} &middot; Answer</span>
                  <Emblem index={i} className={styles.stripEmblem} />
                </header>
                <div className={styles.cardBody}>
                  {hasOptions && (
                    <ol className={styles.options}>
                      {card.options.map((opt, k) => (
                        <li key={k} className={k === card.correctIndex ? styles.correct : undefined}>
                          <span className={styles.optKey}>{String.fromCharCode(65 + k)}</span>
                          <span>
                            {opt}
                            {k === card.correctIndex && <span className={styles.correctTag}>Correct answer</span>}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {card.explanation && <p className={styles.backExplanation}>{card.explanation}</p>}
                </div>
                <button type="button" className={styles.revealBtn} onClick={() => setFlipped(false)}>
                  HIDE THE ANSWER
                </button>
              </article>
            </div>
          </div>

          {next !== null && (
            <div className={`${styles.sideCard} ${styles.sideRight}`} aria-hidden="true" onClick={() => go(next)}>
              <article className={styles.card}>
                <CardFront card={cards[next]} n={next + 1} total={total} topic={topic} />
              </article>
            </div>
          )}
        </div>

        <div className={styles.controls}>
          <button type="button" className={styles.navBtn} onClick={() => go(i - 1)} disabled={total < 2}>
            &lsaquo; Previous
          </button>
          {box !== undefined && (
            <span className={styles.boxBadge} title="Leitner box (read only, changes when you answer in the quiz)">
              Leitner box {box}
            </span>
          )}
          <button type="button" className={styles.navBtn} onClick={() => go(i + 1)} disabled={total < 2}>
            Next &rsaquo;
          </button>
        </div>
        <p className={styles.keysHint}>Left and right arrows browse. Enter or Space flips the card.</p>

        <div className={styles.scroll} aria-live="polite">
          <p>
            {flipped
              ? card.explanation || "This card has no explanation."
              : "Reveal the answer to read the explanation."}
          </p>
        </div>
      </section>

      <section aria-labelledby="tray-heading" className={styles.trayWrap}>
        <h2 id="tray-heading" className={styles.sectionTitle}>CARD COLLECTION</h2>
        <ol className={styles.tray}>
          {cards.map((c, k) => (
            <li key={c.id}>
              <button
                type="button"
                className={`${styles.slot} ${k === i ? styles.slotActive : ""}`}
                aria-current={k === i ? "true" : undefined}
                aria-label={`Card ${k + 1}: ${c.question}`}
                onClick={() => go(k)}
              >
                <span className={styles.slotCard}>
                  <span className={styles.slotStrip}>
                    <span>{pad(k + 1)}</span>
                    <Emblem index={k} className={styles.slotEmblem} />
                  </span>
                  <span className={styles.slotText}>{c.question}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
