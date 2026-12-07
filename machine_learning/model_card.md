# REVIVE S2 model card

Sigmoid-calibrated Logistic Regression, C=0.1, protocol revive-s2-v1.
The model estimates charge-off among historical funded, resolved, US
36-month Lending Club loans. Charged Off maps to 1 and Fully Paid to 0.
Development was 2011–2012. Separate halves of 2013 supplied calibration and
selection. The final 2014 evaluation completed once.

See [measured results](../ML_RESEARCH.md) for discrimination and calibration.
On 2014, ROC-AUC was 0.642617 and mean risk underpredicted observed charge-off
by 1.091 percentage points. The two occupied bands above 40% contained
44 and 4 loans. The cohort and feature timing limitations restrict
interpretation to retrospective educational research. The owner approved
this restricted use. Real approval decisions are outside the intended use.

Frozen manifest SHA-256:
4003c53f5f39212cd3a2f2e344d2a0eca67b9a885409b6385ac63dcb41166795

Joblib SHA-256:
0725261c57d40547ce3d603632f16c1ecb0593e6de5638d48304295b70fc04b5

Final metrics SHA-256:
88f498f2fcd31a681e11ef1b612947f702564ccc470c1044bf1d162e58caa95b

The local manifest defines the eleven ordered predictors, units, missingness,
class mapping and dependency versions. Model-backed use requires the trusted
artifact, validated inputs and the supported 36-month term. The proposed
affordability checks are illustrative policy.
