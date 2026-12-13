import React, { useState } from "react";
import styled from "styled-components";
import { Plus, Trash2, Save, User, Briefcase, GraduationCap, Award, FolderGit2 } from "lucide-react";
import {
  CertificationSchema,
  type Certification,
  type Education,
  type Experience,
  type Project,
  type ResumeData,
} from "../../domain/entities/Resume";

interface ProfileEditorProps {
  data: ResumeData;
  onSave: (updatedData: ResumeData) => Promise<void>;
  isSaving: boolean;
}

const deduplicateList = <T extends { id?: string }>(items: T[] = []): T[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.id || JSON.stringify(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const normalizeProfile = (raw: ResumeData): ResumeData => ({
  ...raw,
  experiences: deduplicateList(raw.experiences),
  education: deduplicateList(raw.education),
  certifications: deduplicateList(raw.certifications),
  skills: deduplicateList(raw.skills),
  projects: deduplicateList(raw.projects || []),
});

const EditorContainerStl = styled.div`
  background-color: #ffffff;
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  display: flex;
  flex-direction: column;
  gap: 24px;

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    margin: var(--mobile-gutter);
    padding: 14px;
    gap: 20px;
    min-width: 0;
  }
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  border-bottom: 2px solid #1e1e1e;
  padding-bottom: 8px;
  margin-bottom: 12px;

  h2 {
    font-size: 1.1rem;
    font-weight: 700;
    color: #1e1e1e;
    margin: 0;
  }
`;

const FieldGrid = styled.div<{ $cols?: number }>`
  display: grid;
  grid-template-columns: repeat(${(props) => props.$cols || 2}, 1fr);
  gap: 12px;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;

  label {
    font-size: 0.8rem;
    font-weight: 600;
    color: #444444;
  }

  input,
  textarea {
    padding: 8px 10px;
    border: 1px solid #d0d0d0;
    border-radius: 5px;
    font-size: 0.85rem;
    outline: none;
    font-family: inherit;

    &:focus {
      border-color: #1e1e1e;
    }
  }

  textarea {
    resize: vertical;
    min-height: 80px;
  }
`;

const CardItem = styled.div`
  border: 1px solid #e5e5e5;
  background-color: #fafafa;
  border-radius: 6px;
  padding: 14px;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 10px;
`;

const DeleteButtonStl = styled.button`
  position: absolute;
  top: 10px;
  right: 10px;
  background: none;
  border: none;
  color: #c62828;
  cursor: pointer;
  padding: 4px;

  &:hover {
    color: #b71c1c;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    position: static;
    align-self: flex-end;
    color: #b91c1c;
  }
`;

const AddButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 5px;
  background-color: #f0f0f0;
  color: #1e1e1e;
  border: 1px dashed #999;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  width: fit-content;

  &:hover {
    background-color: #e5e5e5;
  }
`;

const SaveFloatingBarStl = styled.div`
  display: flex;
  justify-content: flex-end;
  padding-top: 16px;
  border-top: 1px solid #eeeeee;

  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background-color: #1e1e1e;
    color: #ffffff;
    padding: 10px 20px;
    border-radius: 6px;
    font-weight: 600;
    border: none;
    cursor: pointer;

    &:hover {
      background-color: #333333;
    }

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    position: sticky;
    bottom: var(--mobile-nav-offset);
    z-index: 1;
    background: #fff;
    padding: 8px 0;
    button { width: 100%; justify-content: center; }
  }
`;

export const ProfileEditor: React.FC<ProfileEditorProps> = ({ data, onSave, isSaving }) => {
  const [profile, setProfile] = useState<ResumeData>(() => normalizeProfile(data));
  const [previousData, setPreviousData] = useState(data);

  if (data !== previousData) {
    setPreviousData(data);
    setProfile(normalizeProfile(data));
  }

  const handlePersonalChange = (field: keyof ResumeData["personalInfo"], value: string) => {
    setProfile((prev) => ({
      ...prev,
      personalInfo: { ...prev.personalInfo, [field]: value },
    }));
  };

  // Experiências
  const handleAddExperience = () => {
    const newExp: Experience = {
      id: crypto.randomUUID(),
      company: "Nova Empresa",
      role: "Novo Cargo",
      period: "Mês Ano - Atual",
      activities: ["Atividade descritiva"],
    };
    setProfile((prev) => ({ ...prev, experiences: [newExp, ...prev.experiences] }));
  };

  const handleUpdateExperience = <Field extends keyof Experience>(id: string, field: Field, value: Experience[Field]) => {
    setProfile((prev) => ({
      ...prev,
      experiences: prev.experiences.map((exp) => (exp.id === id ? { ...exp, [field]: value } : exp)),
    }));
  };

  const handleDeleteExperience = (id: string) => {
    setProfile((prev) => ({
      ...prev,
      experiences: prev.experiences.filter((exp) => exp.id !== id),
    }));
  };

  // Formação
  const handleAddEducation = () => {
    const newEdu: Education = {
      id: crypto.randomUUID(),
      degree: "Novo Curso / Graduação",
      institution: "Instituição de Ensino",
      status: "Concluído em 2026",
    };
    setProfile((prev) => ({ ...prev, education: [...prev.education, newEdu] }));
  };

  const handleDeleteEducation = (id: string) => {
    setProfile((prev) => ({
      ...prev,
      education: prev.education.filter((edu) => edu.id !== id),
    }));
  };

  // Certificações
  const handleAddCertification = () => {
    const newCert: Certification = {
      id: crypto.randomUUID(),
      name: "Nova Certificação",
      statusOrYear: "Concluído (2026)",
      category: "principal",
    };
    setProfile((prev) => ({ ...prev, certifications: [...prev.certifications, newCert] }));
  };

  const handleDeleteCertification = (id: string) => {
    setProfile((prev) => ({
      ...prev,
      certifications: prev.certifications.filter((cert) => cert.id !== id),
    }));
  };

  // Projetos e Portfólio
  const handleAddProject = () => {
    const newProj: Project = {
      id: crypto.randomUUID(),
      name: "Novo Projeto",
      stack: "Tecnologia / Stack Utilizada",
      description: "Descrição das atividades desenvolvidas, integrações e impactos.",
      link: "",
    };
    setProfile((prev) => ({
      ...prev,
      projects: [...(prev.projects || []), newProj],
    }));
  };

  const handleDeleteProject = (id: string) => {
    setProfile((prev) => ({
      ...prev,
      projects: (prev.projects || []).filter((proj) => proj.id !== id),
    }));
  };

  const handleUpdateProject = (id: string, field: keyof Project, value: string) => {
    setProfile((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((proj) =>
        proj.id === id ? { ...proj, [field]: value } : proj
      ),
    }));
  };

  return (
    <EditorContainerStl>
      {/* 1. Dados Pessoais */}
      <div>
        <SectionHeader>
          <User size={18} />
          <h2>Dados Pessoais e Cabeçalho</h2>
        </SectionHeader>
        <FieldGrid $cols={2}>
          <FormGroup>
            <label>Nome Completo (Espaçado no Cabeçalho)</label>
            <input
              value={profile.personalInfo.fullName}
              onChange={(e) => handlePersonalChange("fullName", e.target.value)}
            />
          </FormGroup>
          <FormGroup>
            <label>Subtítulo / Especialidades Separadas por Pipe</label>
            <input
              value={profile.personalInfo.targetRoleOrTags}
              onChange={(e) => handlePersonalChange("targetRoleOrTags", e.target.value)}
            />
          </FormGroup>
          <FormGroup>
            <label>Cidade / UF</label>
            <input
              value={profile.personalInfo.city}
              onChange={(e) => handlePersonalChange("city", e.target.value)}
            />
          </FormGroup>
          <FormGroup>
            <label htmlFor="profile-phone">Telefone</label>
            <input
              id="profile-phone"
              type="tel"
              autoComplete="tel"
              value={profile.personalInfo.phone}
              onChange={(e) => handlePersonalChange("phone", e.target.value)}
            />
          </FormGroup>
          <FormGroup>
            <label htmlFor="profile-email">E-mail</label>
            <input
              id="profile-email"
              inputMode="email"
              autoComplete="email"
              value={profile.personalInfo.email}
              onChange={(e) => handlePersonalChange("email", e.target.value)}
            />
          </FormGroup>
          <FormGroup>
            <label>Idade (Opcional)</label>
            <input
              value={profile.personalInfo.age || ""}
              onChange={(e) => handlePersonalChange("age", e.target.value)}
            />
          </FormGroup>
        </FieldGrid>
      </div>

      {/* 2. Resumo Profissional */}
      <div>
        <SectionHeader>
          <h2>Resumo Profissional</h2>
        </SectionHeader>
        <FormGroup>
          <textarea
            value={profile.summary}
            onChange={(e) => setProfile((prev) => ({ ...prev, summary: e.target.value }))}
            rows={4}
          />
        </FormGroup>
      </div>

      {/* 3. Experiências Profissionais */}
      <div>
        <SectionHeader>
          <Briefcase size={18} />
          <h2>Experiências Profissionais ({profile.experiences.length})</h2>
        </SectionHeader>
        {profile.experiences.map((exp, idx) => (
          <CardItem key={exp.id ? `${exp.id}-${idx}` : `exp-${idx}`}>
            <DeleteButtonStl onClick={() => handleDeleteExperience(exp.id)} title="Remover experiência">
              <Trash2 size={16} />
            </DeleteButtonStl>
            <FieldGrid $cols={3}>
              <FormGroup>
                <label>Cargo</label>
                <input
                  value={exp.role}
                  onChange={(e) => handleUpdateExperience(exp.id, "role", e.target.value)}
                />
              </FormGroup>
              <FormGroup>
                <label>Empresa</label>
                <input
                  value={exp.company}
                  onChange={(e) => handleUpdateExperience(exp.id, "company", e.target.value)}
                />
              </FormGroup>
              <FormGroup>
                <label>Período</label>
                <input
                  value={exp.period}
                  onChange={(e) => handleUpdateExperience(exp.id, "period", e.target.value)}
                />
              </FormGroup>
            </FieldGrid>
            <FormGroup>
              <label>Atividades (uma por linha)</label>
              <textarea
                value={exp.activities.join("\n")}
                onChange={(e) =>
                  handleUpdateExperience(
                    exp.id,
                    "activities",
                    e.target.value.split("\n").filter((l) => l.trim().length > 0)
                  )
                }
                rows={3}
              />
            </FormGroup>
          </CardItem>
        ))}
        <AddButton onClick={handleAddExperience}>
          <Plus size={14} /> Adicionar Experiência
        </AddButton>
      </div>

      {/* 4. Formação Acadêmica */}
      <div>
        <SectionHeader>
          <GraduationCap size={18} />
          <h2>Formação Acadêmica ({profile.education.length})</h2>
        </SectionHeader>
        {profile.education.map((edu, idx) => (
          <CardItem key={edu.id ? `${edu.id}-${idx}` : `edu-${idx}`}>
            <DeleteButtonStl onClick={() => handleDeleteEducation(edu.id)} title="Remover formação">
              <Trash2 size={16} />
            </DeleteButtonStl>
            <FieldGrid $cols={3}>
              <FormGroup>
                <label>Curso / Grau</label>
                <input
                  value={edu.degree}
                  onChange={(e) =>
                    setProfile((prev) => ({
                      ...prev,
                      education: prev.education.map((it) => (it.id === edu.id ? { ...it, degree: e.target.value } : it)),
                    }))
                  }
                />
              </FormGroup>
              <FormGroup>
                <label>Instituição</label>
                <input
                  value={edu.institution}
                  onChange={(e) =>
                    setProfile((prev) => ({
                      ...prev,
                      education: prev.education.map((it) => (it.id === edu.id ? { ...it, institution: e.target.value } : it)),
                    }))
                  }
                />
              </FormGroup>
              <FormGroup>
                <label>Status / Conclusão</label>
                <input
                  value={edu.status}
                  onChange={(e) =>
                    setProfile((prev) => ({
                      ...prev,
                      education: prev.education.map((it) => (it.id === edu.id ? { ...it, status: e.target.value } : it)),
                    }))
                  }
                />
              </FormGroup>
            </FieldGrid>
          </CardItem>
        ))}
        <AddButton onClick={handleAddEducation}>
          <Plus size={14} /> Adicionar Formação
        </AddButton>
      </div>

      {/* 5. Certificações */}
      <div>
        <SectionHeader>
          <Award size={18} />
          <h2>Certificações ({profile.certifications.length})</h2>
        </SectionHeader>
        {profile.certifications.map((cert, idx) => (
          <CardItem key={cert.id ? `${cert.id}-${idx}` : `cert-${idx}`}>
            <DeleteButtonStl onClick={() => handleDeleteCertification(cert.id)} title="Remover certificação">
              <Trash2 size={16} />
            </DeleteButtonStl>
            <FieldGrid $cols={3}>
              <FormGroup>
                <label>Nome da Certificação</label>
                <input
                  value={cert.name}
                  onChange={(e) =>
                    setProfile((prev) => ({
                      ...prev,
                      certifications: prev.certifications.map((it) => (it.id === cert.id ? { ...it, name: e.target.value } : it)),
                    }))
                  }
                />
              </FormGroup>
              <FormGroup>
                <label>Ano / Carga Horária</label>
                <input
                  value={cert.statusOrYear}
                  onChange={(e) =>
                    setProfile((prev) => ({
                      ...prev,
                      certifications: prev.certifications.map((it) => (it.id === cert.id ? { ...it, statusOrYear: e.target.value } : it)),
                    }))
                  }
                />
              </FormGroup>
              <FormGroup>
                <label>Categoria</label>
                <select
                  value={cert.category}
                  onChange={(e) => {
                    const category = CertificationSchema.shape.category.safeParse(e.currentTarget.value);
                    if (!category.success) return;
                    setProfile((prev) => ({
                      ...prev,
                      certifications: prev.certifications.map((it) =>
                        it.id === cert.id ? { ...it, category: category.data } : it
                      ),
                    }));
                  }}
                  style={{
                    padding: "8px 10px",
                    border: "1px solid #d0d0d0",
                    borderRadius: "5px",
                    fontSize: "0.85rem",
                    outline: "none",
                  }}
                >
                  <option value="principal">Principal</option>
                  <option value="complementar">Complementar</option>
                </select>
              </FormGroup>
            </FieldGrid>
          </CardItem>
        ))}
        <AddButton onClick={handleAddCertification}>
          <Plus size={14} /> Adicionar Certificação
        </AddButton>
      </div>

      {/* 6. Projetos e Portfólio */}
      <div>
        <SectionHeader>
          <FolderGit2 size={18} />
          <h2>Projetos e Portfólio ({(profile.projects || []).length})</h2>
        </SectionHeader>
        {(profile.projects || []).map((proj, idx) => (
          <CardItem key={proj.id ? `${proj.id}-${idx}` : `proj-${idx}`}>
            <DeleteButtonStl onClick={() => handleDeleteProject(proj.id)} title="Remover projeto">
              <Trash2 size={16} />
            </DeleteButtonStl>
            <FieldGrid $cols={3}>
              <FormGroup>
                <label>Nome do Projeto</label>
                <input
                  value={proj.name}
                  onChange={(e) => handleUpdateProject(proj.id, "name", e.target.value)}
                  placeholder="Ex: N1_GuidePro"
                />
              </FormGroup>
              <FormGroup>
                <label>Stack / Tecnologias Utilizadas</label>
                <input
                  value={proj.stack}
                  onChange={(e) => handleUpdateProject(proj.id, "stack", e.target.value)}
                  placeholder="Ex: Next.js ou Laravel + React"
                />
              </FormGroup>
              <FormGroup>
                <label>Link / Repositório / Demo (Opcional)</label>
                <input
                  value={proj.link || ""}
                  onChange={(e) => handleUpdateProject(proj.id, "link", e.target.value)}
                  placeholder="Ex: https://github.com/SirReinato/projeto"
                />
              </FormGroup>
              <FormGroup style={{ gridColumn: "1 / -1" }}>
                <label>Descrição do Projeto / Atividades</label>
                <textarea
                  rows={2}
                  value={proj.description}
                  onChange={(e) => handleUpdateProject(proj.id, "description", e.target.value)}
                  placeholder="Descrição sucinta das funcionalidades, componentes e desafios resolvidos"
                />
              </FormGroup>
            </FieldGrid>
          </CardItem>
        ))}
        <AddButton onClick={handleAddProject}>
          <Plus size={14} /> Adicionar Projeto ao Portfólio
        </AddButton>
      </div>

      <SaveFloatingBarStl>
        <button onClick={() => onSave(profile)} disabled={isSaving}>
          <Save size={16} />
          {isSaving ? "Salvando no Supabase..." : "Salvar Perfil Mestre"}
        </button>
      </SaveFloatingBarStl>
    </EditorContainerStl>
  );
};
