import Link from "next/link";
export function ImportSteps({ step, org }: { step: 1 | 2 | 3; org: string }) {
  return (
    <div className="import-progress">
      <ol aria-label="Catalogue import steps">
        {["Choose source", "Review records", "Draft queue"].map((label, i) => (
          <li
            key={label}
            aria-current={step === i + 1 ? "step" : undefined}
            data-done={i + 1 < step}
          >
            <span aria-hidden="true">{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {step === 3 && (
        <Link
          className="text-link"
          href={"/operations/?org=" + org + "&section=imports#imports"}
        >
          Open draft processing queue →
        </Link>
      )}
    </div>
  );
}
