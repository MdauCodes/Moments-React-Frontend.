
import { useEffect } from "react";
import { COMPANY_EMAIL, COMPANY_PHONE, COMPANY_ADDRESS } from "@/data/products";
import { LegalPageLayout, type LegalSection } from "@/components/LegalPageLayout";
import { SiteLayout } from "@/components/SiteLayout";



/** Shared by the /refunds route and the footer's policy modal, so the
 * content lives in exactly one place. */
export function getRefundsContent() {
  const sections: LegalSection[] = [
    {
      id: "when-applies",
      title: "When a replacement or store credit applies",
      body: (
        <>
          <p>You may be eligible for a replacement, an exchange or store credit if:</p>
          <ul>
            <li>
              The goods arrive <strong>materially defective</strong> (e.g. torn, wet, mis-glued,
              or damaged in transit).
            </li>
            <li>
              You receive the <strong>wrong product, size, colour, or quantity</strong>.
            </li>
            <li>
              The products supplied <strong>differ significantly from what you ordered</strong>.
            </li>
            <li>
              An order paid for in full was <strong>never dispatched</strong> due to an error on
              our part.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "when-declined",
      title: "When a replacement or store credit will not be approved",
      body: (
        <ul>
          <li>
            <strong>Change of mind</strong> once an order has been delivered or collected,
            provided the goods match what was ordered and are not defective.
          </li>
          <li>
            Minor variation in packaging design or supplier batch — this is normal and is not a
            defect.
          </li>
          <li>
            Damage caused by a <strong>third-party courier or sacco that you nominated</strong>{" "}
            (own-courier option). Once goods leave our premises with your chosen transporter,
            risk passes to you. We will help you raise the claim with them where we can.
          </li>
          <li>Damage caused by misuse, exposure to water, or improper storage after delivery.</li>
          <li>
            Requests made more than <strong>14 days</strong> after delivery.
          </li>
        </ul>
      ),
    },
    {
      id: "how-to-request",
      title: "How to request a replacement or store credit",
      body: (
        <>
          <p>
            The quickest way is from your order page: open your order, choose the items that have
            a problem and ask for a replacement or store credit. You can also contact our admin
            team <strong>by email</strong> at{" "}
            <a href={`mailto:${COMPANY_EMAIL}`}>{COMPANY_EMAIL}</a> with the subject line{" "}
            &ldquo;Return Request: [your order reference]&rdquo;. Please include:
          </p>
          <ul>
            <li>
              Your <strong>order reference number</strong> (e.g. MP-XXXXXX) and order date.
            </li>
            <li>The name, email and phone number used at checkout.</li>
            <li>A clear description of the issue and which items are affected.</li>
            <li>
              <strong>Supporting evidence</strong>: clear photos or short videos of the defective
              goods and the packaging they arrived in.
            </li>
            <li>Whether you would prefer a free replacement or store credit.</li>
          </ul>
          <p>
            You can also message us on WhatsApp at{" "}
            <a href={`tel:${COMPANY_PHONE.replace(/\s/g, "")}`}>{COMPANY_PHONE}</a> to flag the
            issue quickly, but the formal request must still come through email so we have a
            written record.
          </p>
        </>
      ),
    },
    {
      id: "timeline",
      title: "Our review process and timelines",
      body: (
        <ul>
          <li>
            We acknowledge every request within <strong>2 business days</strong>.
          </li>
          <li>
            Our team reviews the evidence and, if needed, asks for the affected goods to be
            returned to our shop in Nairobi (we will arrange and cover return transport for
            confirmed defects).
          </li>
          <li>
            We aim to issue a final decision within <strong>7 business days</strong> of receiving
            all evidence (or the returned goods, where applicable).
          </li>
          <li>
            Approved replacements are sent, or your store credit is issued, within{" "}
            <strong>5 business days</strong> of approval. You get a resolution receipt for it.
          </li>
        </ul>
      ),
    },
    {
      id: "alternatives",
      title: "Replacements, exchanges and store credit",
      body: (
        <>
          <p>
            Our default remedy for a confirmed defect or wrong item is a{" "}
            <strong>free replacement</strong> of the affected units from stock. Where a
            replacement isn&apos;t practical (e.g. out of stock) we offer:
          </p>
          <ul>
            <li>
              <strong>Store credit</strong> equal to what you paid for the affected units, as a
              credit code you use at checkout. The code keeps a balance: if your order costs less
              than the credit, the rest stays on the code for your next order. If an order that
              used credit is cancelled or its payment fails, that credit goes back on the code.
              Store credit is valid for <strong>12 months</strong> from the day it is issued.
            </li>
          </ul>
          <p>
            Direct product-for-product exchanges are available for any standard stock item,
            subject to availability.
          </p>
        </>
      ),
    },
    {
      id: "cancellations",
      title: "Cancellations",
      body: (
        <p>
          Once an order has been paid, it cannot be cancelled.
        </p>
      ),
    },
    {
      id: "pickup-own-courier",
      title: "Pickup & own-courier orders",
      body: (
        <ul>
          <li>
            <strong>Shop pickup:</strong> please inspect your order at the counter before you
            leave. We will help resolve any issue immediately.
          </li>
          <li>
            <strong>Own courier / sacco:</strong> please ask the matatu or parcel-service office
            to open the parcel in your presence and report any visible damage to them on the
            spot. Keep the waybill and email us within 24 hours with photos.
          </li>
          <li>
            <strong>Our delivery:</strong> please inspect on receipt and report any visible
            damage within 24 hours.
          </li>
        </ul>
      ),
    },
    {
      id: "governing-law",
      title: "Governing law",
      body: (
        <p>
          This policy is governed by the laws of Kenya and forms part of our{" "}
          <a href="/terms">Terms of Service</a>. Where this policy and the Terms differ on the
          same point, the Terms apply.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: (
        <p>
          Moments Packaging Kenya Ltd
          <br />
          {COMPANY_ADDRESS}
          <br />
          Email: <a href={`mailto:${COMPANY_EMAIL}`}>{COMPANY_EMAIL}</a>
          <br />
          Phone / WhatsApp:{" "}
          <a href={`tel:${COMPANY_PHONE.replace(/\s/g, "")}`}>{COMPANY_PHONE}</a>
        </p>
      ),
    },
  ];

  return {
    title: "Refund & Returns Policy",
    updated: "December 18, 2026",
    intro: (
      <>
        <p
          role="note"
          data-testid="refund-disclaimer"
          style={{ fontWeight: 600, marginBottom: 12 }}
        >
          Important: money paid is not refundable. If there is a problem with your order, we settle
          it with a replacement or store credit.
        </p>
        At Moments Packaging, we are committed to supplying high-quality packaging products. If
        there is an issue with your order, we&apos;re here to help. This policy explains when
        replacements, exchanges or store credit apply, how to request them, and what you can
        expect from our review process.
      </>
    ),
    sections,
    related: [
      { to: "/", label: "Home" },
      { to: "/terms", label: "Terms of Service" },
      { to: "/privacy", label: "Privacy Policy" },
      { to: "/accessibility-policy", label: "Accessibility Policy" },
    ],
  };
}

function RefundsPage() {
  useEffect(() => { document.title = "Refunds & Returns — Moments Packaging Kenya"; }, []);
  const content = getRefundsContent();
  return (
    <SiteLayout>
      <LegalPageLayout {...content} />
    </SiteLayout>
  );
}

export default RefundsPage;
