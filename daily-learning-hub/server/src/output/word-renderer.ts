import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  Table,
  TableRow,
  TableCell,
  WidthType,
  ShadingType
} from 'docx';
import fs from 'fs';
import path from 'path';
import { QAPair } from '../types';

export class WordRenderer {
  /**
   * 将 QA 对渲染为 Word 文档
   */
  async render(qaPairs: QAPair[], date: string, outputDir: string): Promise<string> {
    // 按领域分组
    const grouped = this.groupByDomain(qaPairs);

    // 创建文档
    const doc = new Document({
      sections: [{
        properties: {},
        children: [
          // 标题
          this.createTitle(date),
          
          // 概览
          this.createOverview(qaPairs, grouped),
          
          // 分隔线
          this.createDivider(),
          
          // 按领域组织内容
          ...this.createDomainSections(grouped),
          
          // 今日关键词
          this.createKeywordsSection(qaPairs)
        ]
      }]
    });

    // 生成文件
    const buffer = await Packer.toBuffer(doc);

    // 未指定输出目录时，默认存到当前工作目录下的 output 文件夹
    const resolvedOutputDir = outputDir && outputDir.trim().length > 0
      ? outputDir
      : path.resolve(process.cwd(), 'output');

    // 确保输出目录存在
    if (!fs.existsSync(resolvedOutputDir)) {
      fs.mkdirSync(resolvedOutputDir, { recursive: true });
    }

    let fileName = `每日学习总结-${date}.docx`;
    let outputPath = path.join(resolvedOutputDir, fileName);
    
    try {
      fs.writeFileSync(outputPath, buffer);
    } catch (err: any) {
      if (err.code === 'EBUSY') {
        throw new Error(
          `无法写入文件，请关闭已打开的文档后重试：\n${outputPath}`
        );
      }
      throw err;
    }
    
    return outputPath;
  }

  private groupByDomain(qaPairs: QAPair[]): Record<string, QAPair[]> {
    const grouped: Record<string, QAPair[]> = {};
    
    for (const qa of qaPairs) {
      for (const domain of qa.domain) {
        if (!grouped[domain]) {
          grouped[domain] = [];
        }
        grouped[domain].push(qa);
      }
    }
    
    return grouped;
  }

  private createTitle(date: string): Paragraph {
    return new Paragraph({
      children: [
        new TextRun({
          text: '📚 每日学习总结',
          bold: true,
          size: 48,
          color: '1a1a2e'
        }),
        new TextRun({
          text: `\n${date}`,
          size: 32,
          color: '666666'
        })
      ],
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: {
        after: 400
      }
    });
  }

  private createOverview(qaPairs: QAPair[], grouped: Record<string, QAPair[]>): Paragraph {
    const domains = Object.keys(grouped);
    const domainSummary = domains
      .map(d => `${d}(${grouped[d].length})`)
      .join(' · ');

    return new Paragraph({
      children: [
        new TextRun({
          text: '概览',
          bold: true,
          size: 28,
          color: '16213e'
        }),
        new TextRun({
          text: `\n涉及领域：${domainSummary}`,
          size: 24,
          color: '333333'
        }),
        new TextRun({
          text: `\n知识点总数：${qaPairs.length} 个 QA 对`,
          size: 24,
          color: '333333'
        })
      ],
      spacing: {
        after: 300
      }
    });
  }

  private createDivider(): Paragraph {
    return new Paragraph({
      children: [
        new TextRun({
          text: '━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
          color: 'cccccc'
        })
      ],
      spacing: {
        before: 200,
        after: 200
      }
    });
  }

  private createDomainSections(grouped: Record<string, QAPair[]>): Paragraph[] {
    const sections: Paragraph[] = [];
    
    const domainEmojis: Record<string, string> = {
      '编程': '🔧',
      '设计': '🎨',
      '写作': '✍️',
      '科研': '🔬',
      '数学': '📐',
      '语言学习': '🌐',
      '工具使用': '🛠️',
      '其他': '📝'
    };

    for (const [domain, qas] of Object.entries(grouped)) {
      const emoji = domainEmojis[domain] || '📝';
      
      // 领域标题
      sections.push(new Paragraph({
        children: [
          new TextRun({
            text: `${emoji} ${domain}`,
            bold: true,
            size: 32,
            color: '16213e'
          })
        ],
        heading: HeadingLevel.HEADING_1,
        spacing: {
          before: 400,
          after: 200
        }
      }));

      // QA 对
      for (let i = 0; i < qas.length; i++) {
        const qa = qas[i];
        
        // 问题
        sections.push(new Paragraph({
          children: [
            new TextRun({
              text: `Q${i + 1}: ${qa.question}`,
              bold: true,
              size: 24,
              color: '0f3460'
            })
          ],
          spacing: {
            before: 200,
            after: 100
          }
        }));

        // 答案
        sections.push(new Paragraph({
          children: [
            new TextRun({
              text: `A: ${qa.answer}`,
              size: 22,
              color: '333333'
            })
          ],
          spacing: {
            after: 100
          }
        }));

        // 来源信息
        sections.push(new Paragraph({
          children: [
            new TextRun({
              text: `📍 ${qa.sourcePlatform} · ${this.formatTime(qa.sourceTime)}`,
              size: 18,
              color: '888888',
              italics: true
            })
          ],
          spacing: {
            after: 200
          }
        }));
      }

      // 分隔线
      sections.push(this.createDivider());
    }

    return sections;
  }

  private createKeywordsSection(qaPairs: QAPair[]): Paragraph {
    // 提取关键词（简单的关键词提取）
    const keywords = this.extractKeywords(qaPairs);
    
    return new Paragraph({
      children: [
        new TextRun({
          text: '今日关键词',
          bold: true,
          size: 28,
          color: '16213e'
        }),
        new TextRun({
          text: `\n${keywords.join(' · ')}`,
          size: 24,
          color: '333333'
        })
      ],
      spacing: {
        before: 400,
        after: 200
      }
    });
  }

  private extractKeywords(qaPairs: QAPair[]): string[] {
    // 简单的关键词提取：从问题中提取
    const keywords = new Set<string>();
    
    for (const qa of qaPairs) {
      // 提取问题中的关键词
      const words = qa.question
        .replace(/[^\w\u4e00-\u9fa5]/g, ' ')
        .split(/\s+/)
        .filter((w: string) => w.length > 1);
      
      for (const word of words) {
        keywords.add(word);
      }
    }
    
    // 返回前 10 个关键词
    return Array.from(keywords).slice(0, 10);
  }

  private formatTime(timeStr: string): string {
    try {
      const date = new Date(timeStr);
      return date.toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return timeStr;
    }
  }
}
