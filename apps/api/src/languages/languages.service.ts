import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Language, LanguageKey } from './language.schema';

const defaultLanguages = [
  { key: LanguageKey.C, displayName: 'C', sourceExtension: 'c' },
  { key: LanguageKey.Cpp, displayName: 'C++', sourceExtension: 'cpp' },
  { key: LanguageKey.Python, displayName: 'Python', sourceExtension: 'py' },
  { key: LanguageKey.Java, displayName: 'Java', sourceExtension: 'java' },
] as const;

@Injectable()
export class LanguagesService implements OnModuleInit {
  constructor(
    @InjectModel(Language.name) private readonly languages: Model<Language>,
  ) {}

  async onModuleInit() {
    for (const language of defaultLanguages) {
      await this.languages.updateOne(
        { key: language.key },
        {
          $setOnInsert: {
            ...language,
            version: 'Unconfigured',
            enabled: false,
          },
        },
        { upsert: true },
      );
    }
  }

  listEnabled() {
    return this.languages
      .find({ enabled: true, judge0Id: { $exists: true } })
      .select('key displayName version sourceExtension')
      .sort({ key: 1 })
      .lean();
  }

  listAdmin() {
    return this.languages.find().sort({ key: 1 }).lean();
  }

  async getEnabled(key: LanguageKey) {
    const language = await this.languages
      .findOne({
        key,
        enabled: true,
        judge0Id: { $exists: true },
      })
      .lean();
    if (!language) throw new NotFoundException('Language is unavailable.');
    return language;
  }

  async update(
    key: LanguageKey,
    input: {
      displayName?: string;
      judge0Id?: number;
      version?: string;
      enabled?: boolean;
    },
  ) {
    const language = await this.languages.findOne({ key });
    if (!language) throw new NotFoundException('Language not found.');
    const nextJudge0Id = input.judge0Id ?? language.judge0Id;
    const nextEnabled = input.enabled ?? language.enabled;
    if (nextEnabled && !nextJudge0Id) {
      throw new ConflictException(
        'Configure a Judge0 language ID before enabling this language.',
      );
    }
    Object.assign(language, input);
    await language.save();
    return this.languages.findOne({ key }).lean();
  }
}
