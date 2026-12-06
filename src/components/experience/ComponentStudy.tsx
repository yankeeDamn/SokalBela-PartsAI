"use client";
import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "./Icon";
const studies = [
  {
    name: "Tapered roller bearing",
    family: "Wheel end",
    image: "bearing.webp",
    markers: [
      ["Inner race", 44, 40],
      ["Rollers", 66, 62],
    ],
  },
  {
    name: "Brake drum",
    family: "Braking",
    image: "study-brake-drum.svg",
    markers: [
      ["Mounting face", 41, 36],
      ["Drum wall", 67, 56],
    ],
  },
  {
    name: "Axle assembly",
    family: "Axle systems",
    image: "study-axle.svg",
    markers: [
      ["Spring seat", 34, 51],
      ["Hub flange", 77, 40],
    ],
  },
  {
    name: "Tipping cylinder",
    family: "Hydraulics",
    image: "study-cylinder.svg",
    markers: [
      ["Barrel", 40, 54],
      ["Piston rod", 66, 44],
    ],
  },
  {
    name: "Spur gear",
    family: "Transmission",
    image: "study-gear.svg",
    markers: [
      ["Centre bore", 49, 44],
      ["Gear teeth", 71, 46],
    ],
  },
] as const;
export function ComponentStudy() {
  const [index, setIndex] = useState(0),
    [paused, setPaused] = useState(false),
    [visible, setVisible] = useState(true);
  const frame = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!frame.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const s = studies[index];
  const shift = (delta: number) =>
    setIndex((i) => (i + delta + studies.length) % studies.length);
  return (
    <figure
      className="plate study epc3-study"
      data-paused={paused || !visible}
      ref={frame}
      aria-label="Component study"
    >
      <div className="plate-caption">
        <span>Component study</span>
        <span>{s.family}</span>
      </div>
      <div className="study-stage">
        <div className="study-grid" aria-hidden="true" />
        <div className="study-guides" aria-hidden="true" />
        <div key={s.image} className="study-drawing">
          <Image
            unoptimized
            priority={index === 0}
            src={"/media/" + s.image}
            width={index === 0 ? 870 : 480}
            height={index === 0 ? 720 : 310}
            alt={
              s.name +
              " illustration showing " +
              s.markers.map(([label]) => label.toLowerCase()).join(" and ")
            }
          />
          {s.markers.map(([name, x, y], i) => (
            <span
              key={name}
              className={"study-pin pin-" + i}
              aria-hidden="true"
              style={{ "--x": x + "%", "--y": y + "%" } as CSSProperties}
            >
              <i />
              <b>{name}</b>
            </span>
          ))}
        </div>
        <div className="scan-beam" aria-hidden="true" />
        <button
          type="button"
          className="icon-control study-motion"
          aria-label={
            paused ? "Resume illustration motion" : "Pause illustration motion"
          }
          onClick={() => setPaused(!paused)}
        >
          <Icon name={paused ? "play" : "pause"} size={14} />
        </button>
      </div>
      <figcaption className="study-footer">
        <span aria-live="polite" aria-atomic="true">
          <small>Illustrative model</small>
          <strong>{s.name}</strong>
        </span>
        <span className="study-controls">
          <button
            className="icon-control"
            type="button"
            aria-label="Previous component"
            onClick={() => shift(-1)}
          >
            <Icon name="left" size={16} />
          </button>
          <span>
            {index + 1} / {studies.length}
          </span>
          <button
            type="button"
            className="icon-control"
            aria-label="Next component"
            onClick={() => shift(1)}
          >
            <Icon name="right" size={16} />
          </button>
        </span>
      </figcaption>
    </figure>
  );
}
