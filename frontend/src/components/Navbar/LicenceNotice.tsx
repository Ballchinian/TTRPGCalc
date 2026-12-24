import { RULE_SOURCES } from "../../data/ruleSources";

const LicenceNotice = () => (
    <footer className="container py-3 small" style={{ maxWidth: "900px" }}>
        <details>
            <summary>Unofficial fan tool, not published or endorsed by Paizo. Rules credits and licence</summary>
            <div className="pt-3">
                <p>TTRPG Calculator works out fights for Pathfinder Second Edition. Pathfinder is a trademark of Paizo Inc.</p>
                <p>
                    This product is licensed under the ORC License located at the Library of Congress at TX 9-307-067 and available
                    online at various locations including <a className="text-decoration-underline" href="https://azoralaw.com/orclicense">azoralaw.com/orclicense</a> and
                    others. All warranties are disclaimed as set forth therein. The ORC License does not cover the site's source code
                    or its D&D rules, which the guide credits.
                </p>
                <p>This product is based on the following Licensed Material:</p>
                <ul>
                    {RULE_SOURCES.map(({ title, year, designers, authors }) => (
                        <li key={title}>{title} © {year} Paizo Inc.{designers && ` Designed by ${designers}.`} Authors: {authors}.</li>
                    ))}
                </ul>
                <p>If you use our Licensed Material in your own published works, please credit us as follows: TTRPG Calculator © 2026, ttrpgcalc.netlify.app.</p>
                <p>
                    Reserved Material elements in this product include, but may not be limited to: the site's name and design, the characters
                    Lirian Vess and Brandt Ironhale, and all elements designated as Reserved Material under the ORC License.
                </p>
                <p className="mb-0">This product contains no Expressly Designated Licensed Material.</p>
            </div>
        </details>
    </footer>
);

export default LicenceNotice;
