import Button from '@app/components/Common/Button';
import useToasts from '@app/hooks/useToasts';
import defineMessages from '@app/utils/defineMessages';
import type { OrchestratorSettings as OrchestratorSettingsType } from '@server/lib/settings';
import axios from 'axios';
import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('components.Settings.Orchestrator', {
  heading: 'Stream Orchestrator',
  description:
    'Configure the Stream Orchestrator backend used to display download progress and manage movie requests.',
  enableLabel: 'Enable Stream Orchestrator Addon',
  urlLabel: 'Orchestrator URL',
  urlPlaceholder: 'http://192.168.178.218:8000',
  testButton: 'Test Connection',
  saveButton: 'Save Changes',
  testSuccess: 'Successfully connected to Stream Orchestrator.',
  testFailed: 'Unable to connect to Stream Orchestrator.',
  saveSuccess: 'Stream Orchestrator settings saved.',
  saveFailed: 'Failed to save Stream Orchestrator settings.',
});

const OrchestratorSettings = () => {
  const intl = useIntl();
  const { addToast } = useToasts();
  const { data, mutate } = useSWR<OrchestratorSettingsType>(
    '/api/v1/settings/orchestrator'
  );

  const [enabled, setEnabled] = useState(true);
  const [url, setUrl] = useState('http://192.168.178.218:8000');
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (data) {
      setEnabled(data.enabled);
      setUrl(data.url);
    }
  }, [data]);

  const handleTest = async () => {
    setIsTesting(true);
    try {
      await axios.post('/api/v1/settings/orchestrator/test', { url });
      addToast(intl.formatMessage(messages.testSuccess), {
        appearance: 'success',
        autoDismiss: true,
      });
    } catch {
      addToast(intl.formatMessage(messages.testFailed), {
        appearance: 'error',
        autoDismiss: true,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const resp = await axios.post<OrchestratorSettingsType>(
        '/api/v1/settings/orchestrator',
        { enabled, url }
      );
      await mutate(resp.data, false);
      addToast(intl.formatMessage(messages.saveSuccess), {
        appearance: 'success',
        autoDismiss: true,
      });
    } catch {
      addToast(intl.formatMessage(messages.saveFailed), {
        appearance: 'error',
        autoDismiss: true,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mt-10">
      <div className="mb-6">
        <h3 className="heading">{intl.formatMessage(messages.heading)}</h3>
        <p className="description">
          {intl.formatMessage(messages.description)}
        </p>
      </div>
      <form onSubmit={handleSave} className="section max-w-3xl space-y-6">
        <div className="form-row">
          <label htmlFor="orchestrator-enabled" className="checkbox-label">
            {intl.formatMessage(messages.enableLabel)}
          </label>
          <div className="form-input-area">
            <input
              id="orchestrator-enabled"
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
          </div>
        </div>
        <div className="form-row">
          <label htmlFor="orchestrator-url" className="text-label">
            {intl.formatMessage(messages.urlLabel)}
          </label>
          <div className="form-input-area">
            <div className="form-input-field">
              <input
                id="orchestrator-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={intl.formatMessage(messages.urlPlaceholder)}
              />
            </div>
          </div>
        </div>
        <div className="actions">
          <div className="flex justify-end space-x-3">
            <Button
              type="button"
              buttonType="default"
              disabled={isTesting || !url.trim()}
              onClick={handleTest}
            >
              {intl.formatMessage(messages.testButton)}
            </Button>
            <Button
              type="submit"
              buttonType="primary"
              disabled={isSaving || !url.trim()}
            >
              {intl.formatMessage(messages.saveButton)}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default OrchestratorSettings;
