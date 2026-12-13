import { createGlobalStyle } from 'styled-components';

export const GlobalStyle = createGlobalStyle`
            * {
                box-sizing: border-box;
                padding: 0;
                margin: 0;
            }
            html,
            body,
            div,
            span,
            applet,
            object,
            iframe,
            h1,
            h2,
            h3,
            h4,
            h5,
            h6,
            p,
            blockquote,
            pre,
            a,
            abbr,
            acronym,
            address,
            big,
            cite,
            code,
            del,
            dfn,
            em,
            img,
            ins,
            kbd,
            q,
            s,
            samp,
            small,
            strike,
            strong,
            sub,
            sup,
            tt,
            var,
            b,
            u,
            i,
            center,
            dl,
            dt,
            dd,
            ol,
            ul,
            li,
            fieldset,
            form,
            label,
            legend,
            table,
            caption,
            tbody,
            tfoot,
            thead,
            tr,
            th,
            td,
            article,
            aside,
            canvas,
            details,
            embed,
            figure,
            figcaption,
            footer,
            header,
            hgroup,
            menu,
            nav,
            output,
            ruby,
            section,
            summary,
            time,
            mark,
            audio,
            video {
                margin: 0;
                padding: 0;
                border: 0;
                font-size: 100%;
                font: inherit;
                vertical-align: baseline;
            }
            /* HTML5 display-role reset for older browsers */
            a {
                text-decoration: none;
            }
            html {
                scroll-behavior: smooth;
                --mobile-gutter: 12px;
                --mobile-nav-offset: calc(62px + env(safe-area-inset-bottom));
            }

            :focus-visible {
                outline: 2px solid #2563eb;
                outline-offset: 3px;
            }

            @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
                html {
                    scroll-padding-block: 64px calc(var(--mobile-nav-offset) + 12px);
                }

                body {
                    font-family: system-ui, sans-serif;
                    line-height: 1.45;
                    overflow-wrap: anywhere;
                }

                #root :is(input:not([type="checkbox"], [type="radio"], [type="range"], [type="hidden"]), textarea, select) {
                    min-width: 0;
                    max-width: 100%;
                    font-size: 1rem;
                }

                button, select, summary {
                    min-height: 44px;
                }

                button:is([aria-label], [title]) {
                    min-width: 44px;
                }

                img, video, iframe {
                    max-width: 100%;
                }
            }

            @media (prefers-reduced-motion: reduce) {
                html { scroll-behavior: auto; }
                *, *::before, *::after {
                    animation-duration: 0.01ms !important;
                    transition-duration: 0.01ms !important;
                }
            }

            article,
            aside,
            details,
            figcaption,
            figure,
            footer,
            header,
            hgroup,
            menu,
            nav,
            section {
                display: block;
            }
            body {
                line-height: 1;
            }
            ol,
            ul {
                list-style: none;
            }
            blockquote,
            q {
                quotes: none;
            }
            blockquote:before,
            blockquote:after,
            q:before,
            q:after {
                content: "";
                content: none;
            }
            table {
                border-collapse: collapse;
                border-spacing: 0;
            }
`;
