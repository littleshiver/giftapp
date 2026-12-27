import { useState } from "react";
import { Bell, Code2, Gift, Info, Wallet } from "lucide-react";
import { Title } from "../components/UI";
import { useApp } from "../state/AppState";
import type { ReminderDays } from "../domain/models";
import { holidayEvent, popularHolidays, seasonalHolidays, setHoliday, type Holiday } from "../domain/holidays";
import { currency, currencyUnit, language, longDate, t } from "../utils/format";
import { PreviewBanner, SettingsGroup, SettingsRow, SettingsFormSheet, SheetActions } from "../components/SettingsUi";

export const reminderOptions = (): {value:ReminderDays;label:string}[] => [
  {value:14,label:t("14 days before","За 14 дней")},
  {value:7,label:t("7 days before","За 7 дней")},
  {value:3,label:t("3 days before","За 3 дня")},
  {value:1,label:t("1 day before","За день")},
  {value:0,label:t("On the day","В день события")},
  {value:null,label:t("Don't remind","Не напоминать")},
];
type BudgetKind = "birthdayBudget" | "occasionBudget";
export function SettingsBudgets() {
  const {data,commit,notify} = useApp();
  const [editing,setEditing] = useState<BudgetKind|null>(null);
  const [amount,setAmount] = useState("");
  const current = (key:BudgetKind)=>key==="birthdayBudget"?data.settings.birthdayBudget:(data.settings.occasionBudget??data.settings.birthdayBudget);
  const edit = (key:BudgetKind) => {setEditing(key);setAmount(String(current(key)));};
  const save = () => {
    if(!editing) return;
    const n=Number(amount);
    if(amount.trim()==="" || !Number.isFinite(n) || n<0) return;
    if(commit({...data,settings:{...data.settings,[editing]:n}})){setEditing(null);notify(t("Default budget saved","Бюджет сохранён"));}
  };
  return <div className="settings-page settings-subpage">
    <Title name={t("Budgets & limits","Бюджеты и лимиты")} back="/settings"/>
    <PreviewBanner/>
    <p className="settings-page-intro">{t("Default budget per person for new events. Changes do not affect existing plans.","Сумма на человека для новых событий. Уже созданные планы не изменятся.")}</p>
    <SettingsGroup title={t("DEFAULT AMOUNTS","СУММЫ ПО УМОЛЧАНИЮ")}>
      <SettingsRow icon={Gift} title={t("Birthday","День рождения")} value={currency(current("birthdayBudget"))} onClick={()=>edit("birthdayBudget")}/>
      <SettingsRow icon={Wallet} title={t("Other events","Другие события")} value={currency(current("occasionBudget"))} onClick={()=>edit("occasionBudget")}/>
    </SettingsGroup>
    {editing && <SettingsFormSheet title={editing==="birthdayBudget"?t("Birthday budget","Бюджет на день рождения"):t("Other events","Другие события")} onClose={()=>setEditing(null)}>
      <form className="settings-sheet-form" onSubmit={e=>{e.preventDefault();save();}}>
        <p className="settings-help">{t("This is a starting amount only. You can change the budget for each event later.","Это начальная сумма. Бюджет конкретного события можно изменить отдельно.")}</p>
        <label className="settings-input-label" htmlFor="settings-budget-value">{t("Amount","Сумма")+" ("+currencyUnit()+")"}</label>
        <input id="settings-budget-value" className="control" type="number" min="0" step="any" required autoFocus value={amount} onChange={e=>setAmount(e.target.value)}/>
        <SheetActions onCancel={()=>setEditing(null)}/>
      </form>
    </SettingsFormSheet>}
  </div>;
}
export function SettingsHolidays() {
  const {data,commit,notify,setUi} = useApp();
  const change=(holiday:Holiday,on:boolean)=>{
    const result=setHoliday(data,holiday,on,language);
    if(result.kept){
      notify(t("This event already has gifts, so it stays. You can delete it from its page.","Здесь уже есть подарки, поэтому событие остаётся. Удалить его можно на его странице."));
      return;
    }
    if(!commit(result.data)) return;
    if(!on) notify(t("Removed from the calendar","Убрали из календаря"));
    // A holiday without people is not a plan yet: ask right away.
    else if(result.event && !result.event.people.length) setUi({recipientPickerEventId:result.event.id});
    else notify(t("Added to the calendar ✓","Добавили в календарь ✓"));
  };
  return <div className="settings-page settings-subpage">
    <Title name={t("Holidays","Праздники")} back="/settings"/>
    <PreviewBanner/>
    <p className="settings-page-intro">{t("Turn on a holiday to add it to your calendar.","Включите праздник, и он появится в календаре.")}</p>
    {([[t("POPULAR","ПОПУЛЯРНЫЕ"),popularHolidays],[t("CULTURAL & SEASONAL","КУЛЬТУРНЫЕ И СЕЗОННЫЕ"),seasonalHolidays]] as const).map(([title,items])=><SettingsGroup key={title} title={title}>
      {items.map(holiday=>{
        const event=holidayEvent(data,holiday),on=event?.enabled??false;
        const people=event?.people.map(id=>data.people.find(p=>p.id===id)?.name).filter(Boolean).join(", ");
        return <label className="settings-switch-row settings-holiday-row" key={holiday.key}>
          <span><strong>{t(holiday.en,holiday.ru)}</strong><small>{on?[longDate(event!.date),people].filter(Boolean).join(" · "):holiday.when[language]}</small></span>
          <input type="checkbox" role="switch" aria-label={t(holiday.en,holiday.ru)} checked={on} onChange={e=>change(holiday,e.target.checked)}/>
        </label>;
      })}
    </SettingsGroup>)}
  </div>;
}

/** One rule for every event. Delivery does not exist yet, and the page says so. */
export function SettingsReminders() {
  const {data,commit,notify} = useApp();
  const current=data.settings.reminderDays===undefined?7:data.settings.reminderDays;
  return <div className="settings-page settings-subpage">
    <Title name={t("Reminders","Напоминания")} back="/settings"/>
    <PreviewBanner/>
    <p className="settings-soon" role="note"><Bell size={19} aria-hidden="true"/><span><strong>{t("Coming soon","Скоро")}</strong>
      {t("Notifications don't arrive yet. We'll use this setting once they do.","Уведомления пока не приходят. Когда они появятся, будет действовать эта настройка.")}</span></p>
    <SettingsGroup title={t("FOR ALL EVENTS","ДЛЯ ВСЕХ СОБЫТИЙ")}>
      <div className="settings-reminder-options" role="radiogroup" aria-label={t("Remind me","Напоминать")}>
        {reminderOptions().map(({value,label})=><label key={String(value)} className="settings-switch-row">
          <span><strong>{label}</strong></span>
          <input type="radio" name="reminder" checked={current===value} onChange={()=>{
            if(commit({...data,settings:{...data.settings,reminderDays:value}})) notify(t("Saved ✓","Сохранено ✓"));
          }}/>
        </label>)}
      </div>
    </SettingsGroup>
  </div>;
}
export function SettingsAbout() {
  return <div className="settings-page settings-subpage">
    <Title name={t("About Givvy","О Givvy")} back="/settings"/>
    <PreviewBanner/>
    <div className="settings-about-brand"><div className="settings-about-symbol"><Gift size={26}/></div><strong>givvy</strong><small>{t("Thoughtful gifting, made easier.","Подарки без лишних хлопот.")}</small></div>
    <SettingsGroup title={t("APP","ПРИЛОЖЕНИЕ")}>
      <SettingsRow icon={Info} title={t("Version","Версия")} value="0.1.0"/>
      {import.meta.env.DEV && <SettingsRow icon={Code2} title={t("Developer tools","Инструменты разработчика")} to="/settings/developer"/>}
    </SettingsGroup>
  </div>;
}
export function SettingsDeveloper() {
  const {previewMode,setPreviewMode,budgetsEnabled,setBudgetsEnabled,discoverEnabled,setDiscoverEnabled} = useApp();
  return <div className="settings-page settings-subpage">
    <Title name="Developer tools" back="/settings/about"/>
    <PreviewBanner/>
    <p className="settings-page-intro">Use a sandbox to inspect empty and filled screens. Preview edits never change your account.</p>
    <SettingsGroup title="PREVIEW STATE">
      <div className="settings-dev-content">
        <div className="settings-segmented" role="group" aria-label="Preview state">
          {(["empty","filled"] as const).map(mode=><button data-ph={"settings-preview-"+mode} type="button" key={mode} aria-pressed={previewMode===mode} className={previewMode===mode?"is-active":""} onClick={()=>setPreviewMode(mode)}>{mode==="empty"?"Empty":"Filled"}</button>)}
        </div>
        <p className="settings-help">{previewMode==="my"?"Choose a state to see sample screens.":previewMode==="empty"?"No people, events, gifts or ideas.":"Sample people, events and gifts are shown."}</p>

      </div>
    </SettingsGroup>
    <SettingsGroup title="FEATURE FLAGS">
      <label className="settings-switch-row settings-holiday-row">
        <span><strong>Show budgets</strong><small>Hide budget planning without deleting stored budgets or gift prices.</small></span>
        <input type="checkbox" role="switch" aria-label="Show budgets" checked={budgetsEnabled} onChange={e=>setBudgetsEnabled(e.target.checked)}/>
      </label>
      <label className="settings-switch-row settings-holiday-row">
        <span><strong>Show Ideas feed</strong><small>Swipe section. Hidden until the catalog has 50 ideas.</small></span>
        <input type="checkbox" role="switch" aria-label="Show Ideas feed" checked={discoverEnabled} onChange={e=>setDiscoverEnabled(e.target.checked)}/>
      </label>
    </SettingsGroup>
  </div>;
}
