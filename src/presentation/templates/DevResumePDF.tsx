import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ResumeData } from "../../domain/entities/Resume";
import { devColors as colors, devContacts, devProjectLink, formatDevName } from "./devResumeLayout";

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: 34, paddingVertical: 32, fontFamily: "Helvetica",
    fontSize: 9, lineHeight: 1.34, color: colors.body,
  },
  header: { borderBottomWidth: 0.8, borderBottomColor: colors.ink, paddingBottom: 8 },
  name: { fontSize: 22, lineHeight: 1.16, fontFamily: "Helvetica-Bold", color: colors.ink, marginBottom: 2 },
  role: { fontSize: 11, lineHeight: 1.28, fontFamily: "Helvetica-Bold", color: colors.accent, marginBottom: 5 },
  contacts: { flexDirection: "row", flexWrap: "wrap", columnGap: 9, fontSize: 8.2 },
  link: { color: colors.accent, fontFamily: "Helvetica-Bold", textDecoration: "underline" },
  titleRow: {
    flexDirection: "row", alignItems: "center", gap: 5, marginTop: 12,
    marginBottom: 5, paddingBottom: 3, borderBottomWidth: 0.6, borderBottomColor: colors.rule,
  },
  marker: { width: 5, height: 5, borderRadius: 1, backgroundColor: colors.marker },
  title: { fontFamily: "Helvetica-Bold", color: colors.ink, fontSize: 10.5, lineHeight: 1.24, letterSpacing: 0.6 },
  columns: { flexDirection: "row", columnGap: 8 },
  column: { flex: 1, minWidth: 0 },
  projectRow: { flexDirection: "row", columnGap: 8, marginBottom: 5 },
  card: {
    width: "32.3%", borderWidth: 0.6, borderColor: colors.rule, borderLeftWidth: 1.3,
    borderLeftColor: colors.marker, borderRadius: 3, padding: 6, backgroundColor: colors.card,
  },
  bold: { fontFamily: "Helvetica-Bold", color: colors.ink },
  accent: { fontFamily: "Helvetica-Bold", color: colors.accent },
  stack: { fontSize: 8.2, fontFamily: "Helvetica-Bold", color: colors.accent, marginVertical: 2 },
  cardLink: { marginTop: "auto", paddingTop: 4, fontSize: 8.2, alignSelf: "flex-start" },
  entry: { marginBottom: 5 },
  jobHeader: { flexDirection: "row", justifyContent: "space-between", columnGap: 8, marginBottom: 2 },
  jobTitle: { flex: 1, fontFamily: "Helvetica-Bold", color: colors.ink },
  period: { maxWidth: "40%", fontSize: 8.2, textAlign: "right", fontFamily: "Helvetica-Bold" },
  bullet: { flexDirection: "row", columnGap: 5, marginBottom: 1 },
});

function SectionTitle({ children }: { children: string }) {
  return (
    <View style={styles.titleRow} wrap={false} minPresenceAhead={18}>
      <View style={styles.marker} />
      <Text style={styles.title}>{children}</Text>
    </View>
  );
}

function Bullet({ children }: { children: string }) {
  return (
    <View style={styles.bullet}>
      <Text style={{ color: colors.marker }}>•</Text>
      <Text style={{ flex: 1 }}>{children}</Text>
    </View>
  );
}

export function DevResumePDF({ data, title }: { data: ResumeData; title: string }) {
  const { personalInfo, education, certifications } = data;
  const projects = data.projects ?? [];
  const projectRows = Array.from({ length: Math.ceil(projects.length / 3) }, (_, row) =>
    projects.slice(row * 3, row * 3 + 3)
  );

  const qualificationRows = Array.from({ length: Math.max(education.length, certifications.length) }, (_, index) => ({
    course: education[index],
    certificate: certifications[index],
  }));

  return (
    <Document title={title} subject="Layout Dev">
      <Page size="A4" style={styles.page}>
        <View style={styles.header} wrap={false}>
          <Text style={styles.name}>{formatDevName(personalInfo.fullName).toUpperCase()}</Text>
          <Text style={styles.role}>{personalInfo.targetRoleOrTags.toUpperCase()}</Text>
          <View style={styles.contacts}>
            {devContacts(personalInfo).map(({ label, href }, index) =>
              href ? <Link key={index} src={href} style={styles.link}>{label}</Link>
                : <Text key={index}>{label}</Text>
            )}
          </View>
        </View>

        {Boolean(data.summary?.trim()) && (
          <View>
            <SectionTitle>RESUMO PROFISSIONAL</SectionTitle>
            <Text>{data.summary}</Text>
          </View>
        )}

        {projectRows.length > 0 && (
          <View>
            <SectionTitle>PROJETOS EM DESTAQUE</SectionTitle>
            {projectRows.map((row) => (
              <View key={row[0].id} style={styles.projectRow}>
                {row.map((project) => {
                  const link = devProjectLink(project.link);
                  return (
                    <View key={project.id} style={styles.card}>
                      <Text style={styles.bold} minPresenceAhead={20}>{project.name}</Text>
                      <Text style={styles.stack}>{project.stack}</Text>
                      <Text>{project.description}</Text>
                      {link && <Link src={link.href} style={[styles.link, styles.cardLink]}>{link.label}</Link>}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        )}

        {data.experiences.length > 0 && (
          <View>
            <SectionTitle>EXPERIÊNCIAS PROFISSIONAIS</SectionTitle>
            {data.experiences.map((experience) => (
              <View key={experience.id} style={styles.entry}>
                <View style={styles.jobHeader} wrap={false} minPresenceAhead={experience.activities.length ? 13 : 0}>
                  <Text style={styles.jobTitle}>
                    {experience.role.toUpperCase()} | <Text style={styles.accent}>{experience.company}</Text>
                  </Text>
                  <Text style={styles.period}>{experience.period}</Text>
                </View>
                {experience.activities.map((activity, index) => <Bullet key={index}>{activity}</Bullet>)}
              </View>
            ))}
          </View>
        )}

        {qualificationRows.map(({ course, certificate }, index) => (
          <View key={course?.id ?? certificate?.id} style={styles.columns} wrap={false}>
            {education.length > 0 && (
              <View style={styles.column}>
                {index === 0 && <SectionTitle>FORMAÇÃO ACADÊMICA</SectionTitle>}
                {course && (
                  <View style={styles.entry}>
                    <Text style={styles.bold}>{course.degree}</Text>
                    <Text>{course.institution} | {course.status}</Text>
                  </View>
                )}
              </View>
            )}
            {certifications.length > 0 && (
              <View style={styles.column}>
                {index === 0 && <SectionTitle>CERTIFICAÇÕES</SectionTitle>}
                {certificate && (
                  <View style={styles.entry}>
                    <Text style={styles.bold}>{certificate.name}</Text>
                    <Text>{certificate.statusOrYear}</Text>
                  </View>
                )}
              </View>
            )}
          </View>
        ))}

        {data.skills.length > 0 && (
          <View>
            <SectionTitle>CONHECIMENTOS TÉCNICOS E OPERACIONAIS</SectionTitle>
            {data.skills.map((category) => (
              <View key={category.id} style={styles.entry}>
                <Text style={styles.bold} minPresenceAhead={category.skills.length ? 13 : 0}>{category.categoryName}</Text>
                {category.skills.map((skill, index) => <Bullet key={index}>{skill}</Bullet>)}
              </View>
            ))}
          </View>
        )}

        {data.languages?.length > 0 && (
          <View>
            <SectionTitle>IDIOMAS</SectionTitle>
            {data.languages.map((language, index) => <Text key={index}>{language}</Text>)}
          </View>
        )}
      </Page>
    </Document>
  );
}
