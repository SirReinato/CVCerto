import React from "react";
import styled from "styled-components";
import { AlertTriangle, ArrowRight } from "lucide-react";

const BannerContainerStl = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px;
  border-radius: 12px;
  background: #fffbeb;
  border: 1px solid #fcd34d;
  color: ${(props) => props.theme.colors.textPrimary};
  margin-bottom: 20px;
`;

const BannerHeaderStl = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 700;
  font-size: 0.95rem;
`;

const MissingListStl = styled.ul`
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.88rem;
  color: #78350f;
`;

const ActionButtonStl = styled.button`
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border: none;
  border-radius: 8px;
  background: ${(props) => props.theme.buttons.primary.background};
  color: ${(props) => props.theme.buttons.primary.color};
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;

  &:hover {
    background: ${(props) => props.theme.buttons.primary.hoverBackground};
  }
`;

interface ProfileReadinessBannerProps {
  missingFields: string[];
  onGoToProfile: () => void;
}

export const ProfileReadinessBanner: React.FC<ProfileReadinessBannerProps> = ({
  missingFields,
  onGoToProfile,
}) => {
  if (missingFields.length === 0) return null;

  return (
    <BannerContainerStl>
      <BannerHeaderStl>
        <AlertTriangle size={20} color="#D97706" />
        <span>
          Complete seu Perfil Mestre para liberar a análise de vagas e geração de currículo
        </span>
      </BannerHeaderStl>
      <MissingListStl>
        {missingFields.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </MissingListStl>
      <ActionButtonStl type="button" onClick={onGoToProfile}>
        Completar Perfil Mestre
        <ArrowRight size={15} />
      </ActionButtonStl>
    </BannerContainerStl>
  );
};
