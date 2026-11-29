/* Original formatter regression fixture, authored for this project. */
%macro describe_observation(
  label = a patient fox waits beside the quiet river under a pale morning sky,
  category = field notes
);
  %if %length(&label) > 0 %then %do;
    %put NOTE: &label;
  %end;
%mend describe_observation;

%describe_observation(
  label = several small lanterns illuminate the winding path through the garden,
  category = evening walk
);

data work.observations;
  length label $ 40;
  label='a quiet afternoon';
run;
