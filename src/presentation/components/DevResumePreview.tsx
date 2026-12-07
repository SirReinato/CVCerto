import styled from "styled-components";
import type { ResumeData } from "../../domain/entities/Resume";
import { devColors as colors, devContacts, devProjectLink, formatDevName } from "../templates/devResumeLayout";

const SheetStl = styled.article`
  width: 794px;
  min-height: 1123px;
  padding: 42px 45px;
  background: white;
  color: ${colors.body};
  box-shadow: 0 10px 30px rgb(0 0 0 / 10%);
  font: 12px/1.34 Arial, Helvetica, sans-serif;
  overflow-wrap: anywhere;

  header {
    border-bottom: 1px solid ${colors.ink};
    padding-bottom: 11px;
  }

  h1, h2, h3, p { margin: 0; }
  header > p { margin: 3px 0 7px; }

  h1, h2, h3 {
    color: ${colors.ink};
    line-height: inherit;
    font-family: inherit;
  }

  h1 { font-size: 29px; text-transform: uppercase; }

  h2 {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 16px 0 7px;
    padding-bottom: 4px;
    border-bottom: 1px solid ${colors.rule};
    font-size: 14px;
    letter-spacing: 0.6px;
  }

  h2::before {
    content: "";
    width: 7px;
    height: 7px;
    flex: none;
    border-radius: 1px;
    background: ${colors.marker};
  }

  h3 { font-size: inherit; }
  a { color: ${colors.accent}; font-weight: 700; text-decoration: underline; }
  ul { margin: 2px 0 0; padding-left: 16px; }
  li { margin-bottom: 2px; }
  li::marker { color: ${colors.marker}; }

  @media print {
    width: auto;
    min-height: 0;
    padding: 0;
    box-shadow: none;
    h2, h3 { break-after: avoid; }
  }
`;

const RoleStl = styled.p`
  font-size: 14px;
  font-weight: 700;
  color: ${colors.accent};
  text-transform: uppercase;
`;

const ContactsStl = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  font-size: 11px;
`;

const ProjectsStl = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
`;

const ProjectStl = styled.div`
  display: flex;
  flex-direction: column;
  padding: 8px;
  gap: 3px;
  border: 1px solid ${colors.rule};
  border-left: 2px solid ${colors.marker};
  border-radius: 4px;
  background: ${colors.card};

  strong { color: ${colors.accent}; font-size: 11px; }
  a { margin-top: auto; padding-top: 5px; align-self: flex-start; }
`;

const EntryStl = styled.div`
  margin-bottom: 7px;

  .company { color: ${colors.accent}; }
`;

const ExperienceHeadingStl = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;

  > span { flex: 0 0 auto; max-width: 40%; font-size: 11px; text-align: right; font-weight: 700; }
`;

const QualificationsStl = styled.div`
  display: flex;
  gap: 12px;
  > section { flex: 1; min-width: 0; }
`;

export function DevResumePreview({ data }: { data: ResumeData }) {
  const { personalInfo, summary, experiences, education, certifications, skills, languages } = data;
  const projects = data.projects ?? [];

  return (
    <SheetStl aria-label="Currículo Dev">
      <header>
        <h1>{formatDevName(personalInfo.fullName)}</h1>
        <RoleStl>{personalInfo.targetRoleOrTags}</RoleStl>
        <ContactsStl>
          {devContacts(personalInfo).map(({ label, href }, index) =>
            href ? <a key={index} href={href} target="_blank" rel="noreferrer">{label}</a>
              : <span key={index}>{label}</span>
          )}
        </ContactsStl>
      </header>

      {Boolean(summary?.trim()) && (
        <section>
          <h2>RESUMO PROFISSIONAL</h2>
          <p>{summary}</p>
        </section>
      )}

      {projects.length > 0 && (
        <section>
          <h2>PROJETOS EM DESTAQUE</h2>
          <ProjectsStl>
            {projects.map((project) => {
              const link = devProjectLink(project.link);
              return (
                <ProjectStl key={project.id}>
                  <h3>{project.name}</h3>
                  <strong>{project.stack}</strong>
                  <p>{project.description}</p>
                  {link && <a href={link.href} target="_blank" rel="noreferrer">{link.label}</a>}
                </ProjectStl>
              );
            })}
          </ProjectsStl>
        </section>
      )}

      {experiences.length > 0 && (
        <section>
          <h2>EXPERIÊNCIAS PROFISSIONAIS</h2>
          {experiences.map((experience) => (
            <EntryStl key={experience.id}>
              <ExperienceHeadingStl>
                <h3>{experience.role.toUpperCase()} | <span className="company">{experience.company}</span></h3>
                <span>{experience.period}</span>
              </ExperienceHeadingStl>
              {experience.activities.length > 0 && (
                <ul>{experience.activities.map((activity, index) => <li key={index}>{activity}</li>)}</ul>
              )}
            </EntryStl>
          ))}
        </section>
      )}

      <QualificationsStl>
        {education.length > 0 && (
          <section>
            <h2>FORMAÇÃO ACADÊMICA</h2>
            {education.map((item) => (
              <EntryStl key={item.id}>
                <h3>{item.degree}</h3>
                <p>{item.institution} | {item.status}</p>
              </EntryStl>
            ))}
          </section>
        )}
        {certifications.length > 0 && (
          <section>
            <h2>CERTIFICAÇÕES</h2>
            {certifications.map((item) => (
              <EntryStl key={item.id}>
                <h3>{item.name}</h3>
                <p>{item.statusOrYear}</p>
              </EntryStl>
            ))}
          </section>
        )}
      </QualificationsStl>

      {skills.length > 0 && (
        <section>
          <h2>CONHECIMENTOS TÉCNICOS E OPERACIONAIS</h2>
          {skills.map((category) => (
            <EntryStl key={category.id}>
              <h3>{category.categoryName}</h3>
              {category.skills.length > 0 && (
                <ul>{category.skills.map((skill, index) => <li key={index}>{skill}</li>)}</ul>
              )}
            </EntryStl>
          ))}
        </section>
      )}

      {languages?.length > 0 && (
        <section>
          <h2>IDIOMAS</h2>
          {languages.map((language, index) => <p key={index}>{language}</p>)}
        </section>
      )}
    </SheetStl>
  );
}
