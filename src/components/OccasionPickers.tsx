import {useEffect,useState} from "react";
import {ChevronLeft,ChevronRight,Pencil,Plus,UsersRound} from "lucide-react";
import {useApp} from "../state/AppState";
import type {Idea} from "../domain/models";
import {uid,t} from "../utils/format";
import {discoverySuggestions,ideaFromDiscovery,suggestionFits} from "../domain/discovery";
import {Sheet} from "./Primitives";
import {PersonAvatar,Product} from "./UI";
import {EmptyState} from "./EmptyState";

/** Shared event / Home recipient chooser: edits membership, not the whole occasion. */
export function OccasionRecipientPicker() {
  const {data,ui,setUi,commit,notify,openEditor}=useApp();
  const event=data.events.find(x=>x.id===ui.recipientPickerEventId);
  const [chosen,setChosen]=useState<string[]>([]);
  useEffect(()=>{setChosen(event?.people||[]);},[event?.id,ui.recipientPickerEventId]);
  if(!event)return null;
  const close=()=>setUi({recipientPickerEventId:""});
  const locked=event.kind==="birthday";
  const hasGifts=(pid:string)=>data.gifts.some(g=>g.eventId===event.id&&g.personId===pid);
  const toggle=(id:string,checked:boolean)=>{
    setChosen(current=>checked?[...new Set([...current,id])]:current.filter(pid=>pid!==id));
  };
  const save=()=>{
    if(locked){close();return;}
    if(data.gifts.some(g=>g.eventId===event.id&&!chosen.includes(g.personId))){
      notify(t("Someone who already has gifts here can't be removed.","Нельзя убрать того, для кого уже есть подарки."),"error");return;
    }
    const budgets=Object.fromEntries(Object.entries(event.budgets).filter(([id])=>chosen.includes(id)));
    if(commit({...data,events:data.events.map(e=>e.id===event.id?{...e,people:chosen,budgets}:e)})){
      notify(t("Saved ✓","Сохранено ✓"),"success");close();
    }
  };
  const addNew=()=>{close();openEditor({type:"person",eventId:event.id});};
  return <Sheet title={t("Who gets gifts?","Кому дарим?")} onClose={close}>
    <div className="occasion-picker-content">
      {locked?<EmptyState compact Icon={UsersRound} title={t("Birthday person","Именинник")} description={t("A birthday is linked to one person. Change the birthday in their profile.","День рождения связан с одним человеком. Измените данные в его профиле.")}/>:data.people.length?
        <>
          <p className="occasion-picker-intro">{event.name}</p>
          <div className="occasion-recipient-list" role="group" aria-label={t("Who gets gifts","Кому дарим")}>
            {data.people.map(person=><label className="occasion-recipient-row" key={person.id}>
              <PersonAvatar person={person}/>
              <span>{person.name}{hasGifts(person.id)&&<small>{t("Has gifts","Есть подарки")}</small>}</span>
              <input type="checkbox" aria-label={t(`Include ${person.name}`,`Добавить: ${person.name}`)} checked={chosen.includes(person.id)} disabled={hasGifts(person.id)} onChange={e=>toggle(person.id,e.target.checked)}/>
            </label>)}
          </div>
          <div className="occasion-picker-buttons">
            <button type="button" className="button-secondary" onClick={addNew}><Plus size={16}/>{t("New person","Новый человек")}</button>
            <button type="button" className="button-primary" onClick={save}>{t("Save","Сохранить")}</button>
          </div>
        </>:
        <EmptyState Icon={UsersRound} title={t("No people to choose yet","Пока некому дарить")} description={t("Add your first person. We'll include them in this event.","Добавьте первого человека, и он сразу попадёт в это событие.")} action={{label:t("Add a person","Добавить человека"),onClick:addNew}}/>
      }
    </div>
  </Sheet>;
}

/** The only way to add a gift: who it is for, then an idea or your own, then save. */
export function GiftFlowSheet() {
  const {data,giftFlow,openGiftFlow,closeGiftFlow,openEditor,openGiftPreview}=useApp();
  if(!giftFlow)return null;
  const event=data.events.find(e=>e.id===giftFlow.eventId);
  const single=event?.people.length===1?event.people[0]:undefined;
  const personId=giftFlow.personId??single;
  const person=data.people.find(p=>p.id===personId);
  const choose=(id:string)=>openGiftFlow({...giftFlow,personId:id});
  const addPerson=()=>{closeGiftFlow();openEditor({type:"person",eventId:event?.id,thenGift:true});};

  if(personId===undefined) {
    // People already in this event come first, everyone else stays reachable.
    const inEvent=new Set(event?.people);
    const people=[...data.people].sort((a,b)=>Number(inEvent.has(b.id))-Number(inEvent.has(a.id)));
    return <Sheet title={t("Who is the gift for?","Кому дарим?")} onClose={closeGiftFlow}>
      <div className="occasion-picker-content">
        {people.length?<div className="gift-recipient-choices">
          {people.map(p=><button data-ph="gift-picker-recipient" type="button" className="gift-recipient-option" key={p.id} onClick={()=>choose(p.id)}>
            <PersonAvatar person={p} className="event-person-avatar"/>
            <span className="item-body"><strong>{p.name}</strong></span><ChevronRight size={18}/>
          </button>)}
        </div>:<EmptyState Icon={UsersRound} title={t("Add the first person","Добавьте первого человека")}
          description={t("Then choose a gift for them.","А потом выберем для него подарок.")}
          action={{label:t("Add a person","Добавить человека"),onClick:addPerson}}/>}
        <div className="gift-flow-links">
          {people.length>0&&<button type="button" className="occasion-picker-inline-link" onClick={addPerson}><Plus size={16}/>{t("New person","Новый человек")}</button>}
          {!event&&<button type="button" className="occasion-picker-inline-link" onClick={()=>choose("")}>{t("Not sure yet, save as an idea","Пока не знаю, сохранить как идею")}</button>}
        </div>
      </div>
    </Sheet>;
  }

  const context={eventId:event?.id,personId};
  const own=()=>{closeGiftFlow();openEditor({type:"gift",...context});};
  const use=(idea:Idea)=>{closeGiftFlow();openEditor({type:"gift",...context,prefill:idea});};
  const saved=data.ideas.filter(idea=>!idea.personId||idea.personId===personId);
  const suggested=discoverySuggestions.filter(item=>
    !data.skipped.includes(item.id)&&!data.ideas.some(idea=>idea.sourceDiscoveryId===item.id));
  return <Sheet title={person?t(`Gift for ${person.name}`,`Подарок: ${person.name}`):t("New gift idea","Новая идея")} onClose={closeGiftFlow}>
    <div className="occasion-picker-content">
      {single===undefined&&<button type="button" className="occasion-picker-back" onClick={()=>openGiftFlow({eventId:giftFlow.eventId})}>
        <ChevronLeft size={17}/>{t("Someone else","Другой человек")}</button>}
      <button data-ph="gift-picker-new" type="button" className="gift-flow-own" onClick={own}>
        <span className="gift-flow-own-icon" aria-hidden="true"><Pencil size={19}/></span>
        <span><strong>{t("Add your own gift","Вписать свой подарок")}</strong>
          <small>{t("When you already know what to give","Если уже знаете, что дарить")}</small></span>
        <ChevronRight size={18} aria-hidden="true"/>
      </button>
      {saved.length>0&&<section aria-label={t("Your ideas","Ваши идеи")}>
        <h3 className="gift-flow-title">{t("Your ideas","Ваши идеи")}</h3>
        <div className="gift-picker-ideas">{saved.map(idea=><div key={idea.id} className="gift-picker-option">
          <Product item={idea} onClick={()=>{closeGiftFlow();openGiftPreview(`idea:${idea.id}`,context);}}/>
          <button type="button" className="gift-picker-select-idea" aria-label={t(`Use idea ${idea.name}`,`Выбрать идею: ${idea.name}`)} onClick={()=>use(idea)}>
            {t("Choose","Выбрать")}</button>
        </div>)}</div>
      </section>}
      {suggested.length>0&&<section aria-label={t("Ideas from Givvy","Идеи от Givvy")}>
        <h3 className="gift-flow-title">{t("Ideas from Givvy","Идеи от Givvy")}</h3>
        <div className="gift-picker-ideas">{suggested.map(item=>{
          const idea=ideaFromDiscovery(item,personId,uid());
          return <div key={item.id} className="gift-picker-option">
            <Product item={idea} noteText={suggestionFits(item)} onClick={()=>{closeGiftFlow();openGiftPreview(`idea:${item.id}`,{...context,prefill:idea});}}/>
            <button type="button" className="gift-picker-select-idea" aria-label={t(`Use suggestion ${idea.name}`,`Выбрать идею: ${idea.name}`)} onClick={()=>use(idea)}>
              {t("Choose","Выбрать")}</button>
          </div>;
        })}</div>
      </section>}
    </div>
  </Sheet>;
}
